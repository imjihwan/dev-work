"""Virtual BLE Studio for the Android emulator netsim only. No physical radio."""
import asyncio
from pathlib import Path
import sys
import time
from bumble.device import Device
from bumble.transport import open_transport
from bumble.hci import Address
from bumble.gatt import Characteristic, CharacteristicValue, Service
from bumble.core import AdvertisingData as AD

SERVICE='0000e0ff-3c17-d293-8e48-14fe2e4da212'
def crc(data):
    x=0
    for b in data:
        x^=b
        for _ in range(8):
            x=(x>>1)^(0x8408 if x&1 else 0)
    return x.to_bytes(2,'little')

def msg(cmd,body):
    packet=b'\x58\x02\x07'+cmd.to_bytes(2,'little')+(12+len(body)).to_bytes(4,'little')+b'\xc1'+body
    return packet+crc(packet)

def log(*items):
    print(round(time.monotonic(),2),*items,flush=True)

async def main():
    control=Path(sys.argv[1])
    async with await open_transport('android-netsim:name=FrontLab') as hci:
        device=Device.with_hci('XBLOOM LAB',Address('F2:15:AD:11:22:33'),hci.source,hci.sink)
        device.gatt_server.max_mtu=185
        # A peripheral can advertise yet ignore the central's connection request.
        import dataclasses
        send=device.send_sync_command
        async def filtered(cmd,*args,**kwargs):
            if mode()=='blocked' and hasattr(cmd,'advertising_filter_policy'):
                log('filtered',type(cmd).__name__)
                cmd=dataclasses.replace(cmd,advertising_filter_policy=2)
            return await send(cmd,*args,**kwargs)
        device.send_sync_command=filtered
        prop,perm=Characteristic.Properties,Characteristic.Permissions
        rx=Characteristic('FFE2',prop.NOTIFY,perm.READABLE,b'')
        aux=Characteristic('FFE3',prop.NOTIFY,perm.READABLE,b'')
        def mode():
            return control.read_text().strip() if control.exists() else 'normal'
        def on_connect(connection):
            log('connected')
            connection.on('disconnection',lambda *args:log('disconnected',*args))
        device.on('connection',on_connect)
        timeline=set()
        def clear_timeline():
            for task in list(timeline): task.cancel()
        def schedule(coro):
            task=asyncio.create_task(coro)
            timeline.add(task)
            task.add_done_callback(timeline.discard)
        async def handle(connection,b):
            cmd=int.from_bytes(b[3:5],'little')
            log('write',cmd,'bytes',len(b),'mtu',connection.att_mtu)
            # Delays in seconds: one-way link, idle, recipe ready, grinder start.
            # The simulated link is additional to the emulator's actual GATT path.
            profiles={'slowbrew':(0,1.3,4.9,3.5),'quick':(.03,.2,.3,.5),
                      'lag':(.2,1.3,4.9,3.5),'verylate':(.25,.4,11.,.8)}
            profile=mode()
            if profile in profiles and cmd!=8100:
                link,idle,ready,start_delay=profiles[profile]
                log('profile',profile,'one_way',link)
                async def after_link():
                    await asyncio.sleep(link)
                    log('received',cmd)
                # Emulator only. Delay notifications independently from ATT writes.
                async def status_later(v,delay):
                    await asyncio.sleep(link+delay)
                    log('machine response',v)
                    await asyncio.sleep(link)
                    if connection in device.connections.values():
                        log('status',v)
                        await device.notify_subscribers(rx,msg(8023,v.to_bytes(4,'little')))
                if cmd in (8022,4507,40519): clear_timeline()
                schedule(after_link())
                if cmd==8022: schedule(status_later(1,idle))
                elif cmd in (8001,8004): schedule(status_later(31,ready))
                elif cmd==8002:
                    for v,delay in [(34,start_delay),(16,start_delay+1.5),(36,start_delay+(9.5 if profile=="slowbrew" else 3))]:
                        schedule(status_later(v,delay))
                elif cmd in (4507,40519): schedule(status_later(1,1))
                elif cmd not in (8102,8104): log('UNEXPECTED COMMAND')
                return
            if cmd!=8100 or b!=msg_request:
                log('UNEXPECTED COMMAND')
                return
            behavior=mode()
            if behavior=='silent':return
            await asyncio.sleep(.07)
            await device.notify_subscribers(rx,msg(8100,b''))
            if behavior=='ack':return
            await asyncio.sleep(.1)
            info=msg(40521,(b'J20' if behavior=='wrong' else b'J15')+b'0000000001'+bytes(50))
            channel=aux if behavior=='aux' else rx
            if behavior=='truncated':
                await device.notify_subscribers(channel,info[:20])
            await device.notify_subscribers(channel,info)
            log('replied',behavior)
        start=bytes.fromhex('58 01 01 a4 1f 14 00 00 00 01 b9 00 00 00 01 00 00 00')
        msg_request=start+crc(start)
        tx=Characteristic('FFE1',prop.WRITE|prop.WRITE_WITHOUT_RESPONSE,perm.WRITEABLE,CharacteristicValue(write=handle))
        rx.on('subscription',lambda *a:log('FFE2',a[1:]))
        aux.on('subscription',lambda *a:log('FFE3',a[1:]))
        device.add_service(Service(SERVICE,[tx,rx,aux]))
        await device.power_on()
        ad=bytes(AD([(AD.FLAGS,bytes([6])),(AD.COMPLETE_LOCAL_NAME,b'XBLOOM LAB')]))
        await device.start_advertising(auto_restart=True,advertising_data=ad,advertising_interval_min=100,advertising_interval_max=150)
        log('ready')
        paused=False
        while mode()!='stop':
            await asyncio.sleep(.2)
            if mode()=='away' and not paused:
                await device.stop_advertising()
                paused=True
                log('unavailable')
            # A brief opportunity to connect after a stale scan result.
            # The advertisement stops after the window, an established link stays up.
            if mode()=='window' and paused:
                await device.start_advertising(auto_restart=False,advertising_data=ad,advertising_interval_min=45,advertising_interval_max=55)
                log('window open')
                await asyncio.sleep(.32)
                if not device.connections:
                    await device.stop_advertising()
                log('window ended',len(device.connections))
                control.write_text('away')
                continue
            if mode() not in ('away','stop') and paused:
                await device.start_advertising(auto_restart=True,advertising_data=ad,advertising_interval_min=100,advertising_interval_max=150)
                paused=False
                log('available')
            if mode()=='drop' and device.connections:
                control.write_text('normal')
                await next(iter(device.connections.values())).disconnect()
        await device.power_off()
asyncio.run(main())
