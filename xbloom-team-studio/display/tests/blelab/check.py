"""Run native panel registration over an isolated Bumble BLE link. No physical radio."""
import argparse
import asyncio
import hashlib
import json
import subprocess
import tempfile
import zipfile
from pathlib import Path

from bumble.controller import Controller
from bumble.core import UUID
from bumble.device import Device, Peer
from bumble.gatt import Characteristic as C, CharacteristicValue, Service
from bumble.hci import Address
from bumble.host import Host
from bumble.link import LocalLink

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SERVICE = "0000e0ff-3c17-d293-8e48-14fe2e4da212"
HELLO = bytes.fromhex("580101a41f1400000001b900000001000000bdd1")
CCCD = UUID("2902")


def compile_client(args, tmp):
    # Use radio.cjs only for Arduino and unused scanner definitions.
    prefix = subprocess.check_output(["node", "tests/radio.cjs"], cwd=ROOT).decode()
    prefix = prefix.split("void delay(int ms)")[0] + prefix[prefix.index("void xQueueReset"):prefix.index("using Callback=")]
    if args.archive:
        with zipfile.ZipFile(args.archive) as z:
            def source(name):
                return z.read("CoffeeDesk/BloomPanel/" + name).decode()
            first = prefix.index("#include <stdint.h>")
            prefix = prefix[:first] + source("recipe.h").replace("#pragma once", "") + prefix[prefix.index("#ifdef _WIN32"):]
            link = source("link.h")
    else:
        link = (ROOT / "BloomPanel/link.h").read_text(encoding="utf8")
    body = link[link.index("static std::atomic<int> water"):link.index("static void connectWorker")]
    print('Compiled registration source SHA256:', hashlib.sha256(body.encode()).hexdigest())
    cpp = Path(tmp) / "check.cpp"
    cpp.write_text('#include <cstdlib>\n' + prefix + (HERE / 'transport.inc').read_text() + '\n' + body + (HERE / 'check.inc').read_text(),encoding='utf8')
    exe = Path(tmp) / 'panel.exe'
    subprocess.run([args.zig,"c++","-std=c++17","-O0",str(cpp),"-o",str(exe)], check=True)
    return exe


class Lab:
    def __init__(self, mode, frames):
        self.mode, self.frames = mode, frames
        self.replies = []
        self.writes = []
        self.links = 0
        self.conn = None
        self.online = False
        self.rx = C('FFE2', C.Properties.NOTIFY, C.Permissions.READABLE, b'')
        self.aux = C('FFE3', C.Properties.NOTIFY, C.Permissions.READABLE, b'')
        self.tx = C('FFE1', C.Properties.WRITE | C.Properties.WRITE_WITHOUT_RESPONSE,
                    C.Permissions.WRITEABLE, CharacteristicValue(write=self.on_write))
        link = LocalLink()
        def endpoint(n):
            a = Address('EE:00:00:00:01:0' + str(n))
            c = Controller(str(n), link=link, public_address=a)
            return Device('test' + str(n), a, host=Host(c,c))
        self.client, self.server = endpoint(1), endpoint(2)
        self.server.add_service(Service(SERVICE, [self.tx,self.rx,self.aux]))
        if mode == 'small_mtu':
            self.server.gatt_server.max_mtu = 23

    async def on_write(self, connection, value):
        assert bytes(value) == HELLO
        self.writes.append(self.kind)
        self.attempt += 1
        if self.mode == 'drop_then_retry' and self.links==1:
            await connection.disconnect()
            return
        # Model a device that misses the first command on EVERY new link.
        # ATT requests are accepted by GATT but not processed by the app.
        if self.mode in ('command_retry','drop_then_retry') and (self.attempt == 1 or self.kind != 'WRITE0'):
            return
        if self.mode == 'settling' and self.ticks < 500:
            return
        if self.mode == 'silent' or (self.mode == 'first_lost' and len(self.writes)==1):
            return
        if self.mode == 'confirmed_only' and self.kind != 'WRITE1':
            return
        if self.mode == 'disconnect':
            await connection.disconnect()
            return
        for frame in self.frames:
            if self.mode == 'only_status' and frame.get('cmdCodeLE') in (8100,40521):
                continue
            if (self.mode == 'only_ack' or (self.mode == 'ack_first' and self.attempt==1)) and frame.get('cmdCodeLE') == 40521:
                continue
            char = self.rx if frame['characteristic']=='FFE2' else self.aux
            if self.mode == 'aux_only':
                char = self.aux
            raw = bytes.fromhex(frame['rawHex'])
            if self.mode == 'prefix' and frame.get('cmdCodeLE') == 40521:
                await self.server.notify_subscribers(char, raw[:18])
            if self.mode == 'damaged' and frame.get('cmdCodeLE') in (40521,8100):
                raw = raw[:-1] + bytes([raw[-1] ^ 1])
            await self.server.notify_subscribers(char, raw)

    async def rpc(self, line):
        if line == 'CONNECT':
            self.links += 1
            self.ticks = self.attempt = 0
            await self.server.start_advertising(advertising_interval_min=20,advertising_interval_max=20)
            self.conn = await self.client.connect(self.server.random_address,timeout=3)
            self.peer = Peer(self.conn)
            self.online = True
            self.conn.on('disconnection', self.lost)
        elif line == 'MTU':
            return await self.peer.request_mtu(185)
        elif line == 'SERVICE':
            self.svc = (await self.peer.discover_service(SERVICE))[0]
        elif line == 'CHARS':
            self.a,self.b,self.c = await self.svc.discover_characteristics()
            assert [o.uuid for o in (self.a,self.b,self.c)] == [UUID(x) for x in ('FFE1','FFE2','FFE3')]
            return 7
        elif line in ('FIND','REFRESH'):
            if line == 'REFRESH' or not self.b.descriptors:
                await self.b.discover_descriptors()
            return int(self.b.get_descriptor(CCCD) is not None)
        elif line == 'READ':
            return int(await self.b.get_descriptor(CCCD).read_value() == b'\x01\x00')
        elif line in ('SUB2','SUB3'):
            char = self.b if line=='SUB2' else self.c
            await char.subscribe(lambda data: self.replies.append(line[-1]+data.hex()))
            assert await char.get_descriptor(CCCD).read_value()==b'\x01\x00'
        elif line.startswith('WRITE'):
            self.kind, raw = line.split()
            assert bytes.fromhex(raw) == HELLO
            await self.a.write_value(bytes.fromhex(raw), with_response=self.kind=='WRITE1')
            await asyncio.sleep(.035)
        elif line == 'DROP':
            await self.conn.disconnect()
        elif line == 'POLL':
            self.ticks += 1
        else:
            raise ValueError(line)
        return 1

    def lost(self,*args):
        self.online = False
        self.replies.append('!')

    async def run(self, exe):
        await self.client.power_on()
        await self.server.power_on()
        try:
            return await self.drive(exe)
        finally:
            if self.online:
                await self.conn.disconnect()
            await asyncio.sleep(.02)
            await self.server.power_off()
            await self.client.power_off()

    async def drive(self, exe):
        proc = await asyncio.create_subprocess_exec(str(exe),stdin=-1,stdout=-1)
        try:
            while line := await proc.stdout.readline():
                cmd = line.decode().strip()
                if cmd.startswith('RESULT '):
                    result,studio,verified = cmd.split()[1:]
                    assert bool(int(verified)) == bool(int(studio)) == (result=='OK')
                    assert await proc.wait()==0
                    return result
                rc = await self.rpc(cmd)
                proc.stdin.write(('\n'.join(self.replies+[f'={rc}'])+'\n').encode())
                self.replies.clear()
                await proc.stdin.drain()
            raise RuntimeError('panel bridge exited early')
        finally:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()


async def main():
    p=argparse.ArgumentParser()
    p.add_argument('capture', type=Path)
    p.add_argument('--zig',default='zig')
    p.add_argument('--archive',type=Path)
    args=p.parse_args()
    frames=json.loads(args.capture.read_text(encoding='utf8'))['sections']['info']['handshakeFrames']
    with tempfile.TemporaryDirectory() as tmp:
        exe=compile_client(args,tmp)
        for mode in ['normal','command_retry','ack_first','settling','drop_then_retry','first_lost','confirmed_only','silent','only_status','only_ack','small_mtu','aux_only','prefix','disconnect','damaged']:
            lab=Lab(mode,frames)
            result=await asyncio.wait_for(lab.run(exe),12)
            print(mode,result,lab.links,lab.writes,flush=True)
            if mode=='normal':
                assert result=='OK' and lab.writes==['WRITE0']
            if mode in ('silent','only_status','disconnect','damaged'):
                assert result=='C7'
            if mode in ('only_ack','small_mtu'):
                assert result=='C9'
            if not args.archive:
                if mode=='drop_then_retry':
                    assert result=='OK' and lab.links==2 and lab.writes==['WRITE0']*3
                if mode in ('first_lost','command_retry','ack_first','settling'):
                    assert result=='OK' and lab.links==1 and lab.writes==['WRITE0','WRITE0']
                if mode=='confirmed_only':
                    assert result=='OK' and lab.links==1 and lab.writes[-1]=='WRITE1'
                if mode in ('aux_only','prefix'):
                    assert result=='OK'

if __name__=='__main__':
    asyncio.run(main())
