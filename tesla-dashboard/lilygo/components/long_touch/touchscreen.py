from esphome import pins
import esphome.codegen as cg
import esphome.config_validation as cv
from esphome.components import i2c, touchscreen
from esphome.const import CONF_ID, CONF_RESET_PIN, CONF_INTERRUPT_PIN

DEPENDENCIES = ['i2c']
ns = cg.esphome_ns.namespace('long_touch')
LongTouch = ns.class_('LongTouch', touchscreen.Touchscreen, i2c.I2CDevice)
CONFIG_SCHEMA = touchscreen.touchscreen_schema('30ms').extend({
    cv.GenerateID(): cv.declare_id(LongTouch),
    cv.Required(CONF_RESET_PIN): pins.gpio_output_pin_schema,
    cv.Required(CONF_INTERRUPT_PIN): pins.internal_gpio_input_pin_schema,
}).extend(i2c.i2c_device_schema(0x58))

async def to_code(config):
    var = cg.new_Pvariable(config[CONF_ID])
    await touchscreen.register_touchscreen(var, config)
    await i2c.register_i2c_device(var, config)
    cg.add(var.set_reset_pin(await cg.gpio_pin_expression(config[CONF_RESET_PIN])))
    cg.add(var.set_interrupt_pin(await cg.gpio_pin_expression(config[CONF_INTERRUPT_PIN])))
