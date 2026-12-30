import esphome.codegen as cg
import esphome.config_validation as cv
from esphome.components import i2c
from esphome.const import CONF_ID
DEPENDENCIES = ['i2c']
ns = cg.esphome_ns.namespace('device_battery')
DeviceBattery = ns.class_('DeviceBattery', cg.PollingComponent, i2c.I2CDevice)
CONFIG_SCHEMA = cv.Schema({cv.GenerateID(): cv.declare_id(DeviceBattery)}).extend(cv.polling_component_schema('5s')).extend(i2c.i2c_device_schema(0x6A))
async def to_code(config):
    var = cg.new_Pvariable(config[CONF_ID])
    await cg.register_component(var, config)
    await i2c.register_i2c_device(var, config)
