"""Check a single explicitly named xBloom from this computer. No brew opcodes."""
import argparse
import asyncio
import re
import tempfile
from collections import Counter
from bleak import BleakClient, BleakScanner
from bleak.uuids import normalize_uuid_str
from check import Lab, SERVICE, HELLO, compile_client


class Direct(Lab):
    def __init__(self, target):
        self.target = target
        self.client = None
        self.replies = []
        self.rx = Counter()
        self.disconnected = False
        self.mtu = None
        self.writes = 0
        self.links = 0

    def collect(self, channel, data):
        self.rx[channel] += 1
        self.replies.append(channel + data.hex())

    async def rpc(self, line):
        if line == 'CONNECT':
            if self.links >= 2:
                raise RuntimeError('connection limit')
            self.links += 1
            self.client = BleakClient(self.target, timeout=9, winrt={'use_cached_services':False})
            await self.client.connect()
            return int(self.client.is_connected)
        client = self.client
        if line == 'DROP':
            await client.disconnect()
            return 1
        if not client.is_connected:
            self.disconnected = True
            self.replies.append('!')
            return 0
        if line == 'MTU':
            self.mtu = client.mtu_size
            return self.mtu
        if line == 'SERVICE':
            self.service = client.services.get_service(SERVICE)
            if self.service is None:
                raise RuntimeError('vendor service absent, stopped before any write')
        elif line == 'CHARS':
            def char(uuid):
                return self.service.get_characteristic(normalize_uuid_str(uuid))
            self.tx,self.primary,self.aux = char('ffe1'),char('ffe2'),char('ffe3')
            if not self.tx or not self.primary or 'notify' not in self.primary.properties:
                raise RuntimeError('wrong channel layout, stopped before any write')
            self.config = next((d for d in self.primary.descriptors if d.uuid==normalize_uuid_str('2902')),None)
            return (int('write-without-response' in self.tx.properties)
                    + 2*int('write' in self.tx.properties)
                    + 4*int(self.aux is not None and 'notify' in self.aux.properties))
        elif line in ('FIND','REFRESH'):
            return int(self.config is not None)
        elif line == 'READ':
            try:
                flags = await client.read_gatt_descriptor(self.config.handle, use_cached=False)
                return int(bool(flags and flags[0]&1))
            except Exception:
                return 0
        elif line in ('SUB2','SUB3'):
            char = self.primary if line=='SUB2' else self.aux
            if line=='SUB2' and getattr(self,'enabled',None) is client:
                await client.stop_notify(char)
            try:
                await client.start_notify(char,lambda _,data:self.collect(line[-1],data))
            except Exception:
                if line=='SUB3':
                    return 0
                raise
            if line=='SUB2':
                self.enabled = client
        elif line.startswith('WRITE'):
            kind,raw = line.split()
            if (kind not in ('WRITE0','WRITE1') or bytes.fromhex(raw)!=HELLO
                    or self.writes>=5 or getattr(self,'enabled',None) is not client):
                raise RuntimeError('refusing unexpected write')
            self.writes += 1
            await client.write_gatt_char(self.tx, HELLO, response=kind=='WRITE1')
        elif line=='POLL':
            await asyncio.sleep(.010)
        else:
            raise ValueError(line)
        return 1

    def outcome(self, result):
        if result == 'OK':
            return 'Studio registration reply verified on the PC transport'
        if self.disconnected:
            return 'BLE disconnected before Studio verification'
        if result == 'C7':
            if not self.rx:
                return 'Notifications enabled, no incoming data during registration'
            if not self.rx['2']:
                return 'Only the auxiliary channel delivered data'
            return 'Primary data received but no accepted registration reply'
        if result == 'C9':
            return 'Reply received without usable Studio identity'
        return 'Registration stopped at ' + result

    async def run(self, exe):
        try:
            return await self.drive(exe)
        finally:
            if self.client and self.client.is_connected:
                await self.client.disconnect()


async def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('suffix',type=str.upper)
    parser.add_argument('--seconds',type=int,default=30)
    parser.add_argument('--zig',default='zig')
    args=parser.parse_args()
    args.archive=None
    if not re.fullmatch('[A-Z0-9]{6}',args.suffix):
        parser.error('expected six characters after XBLOOM')
    name='XBLOOM '+args.suffix
    matches={}
    def detect(device,advert):
        if (advert.local_name or '').strip().upper()==name:
            matches[device.address]=device
    with tempfile.TemporaryDirectory() as tmp:
        exe=compile_client(args,tmp)
        async with BleakScanner(detection_callback=detect,scanning_mode='active'):
            await asyncio.sleep(args.seconds)
        if len(matches)!=1:
            print('Exact matches:',len(matches),'Connections: 0 Writes: 0')
            return
        link=Direct(next(iter(matches.values())))
        result=await asyncio.wait_for(link.run(exe),45)
        print(result, link.outcome(result), 'MTU', link.mtu, 'Greetings', link.writes)


if __name__=='__main__':
    asyncio.run(main())
