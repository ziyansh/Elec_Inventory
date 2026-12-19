import { subcategoriesOf } from '../../shared/catalog'

// 类型（立创小类）推断：报价单只给出“目录”（大类），小类需要从商品名称/参数/封装里提取关键字。
// 规则按大类分组，命中即返回；找不到时返回 null，由用户在界面里手工选择。

export interface SubcategoryInput {
  category?: string | null
  name?: string | null
  params?: string | null
  package?: string | null
  value?: string | null
}

/** 贴片封装特征（用于在同类里区分贴片/直插） */
const SMD_PACKAGE = /^(0201|0402|0603|0805|1206|1210|1812|2010|2512|SMD|DFN|QFN|SOP|SOIC|TSSOP|MSOP|LQFP|QFP|SOT|TO-?252|TO-?263|LFCSP|ESOP|TSOT)/i

/** 在大类的小类清单里按关键字找第一个匹配项 */
function pick(category: string, keywords: string[]): string | null {
  const list = subcategoriesOf(category)
  for (const keyword of keywords) {
    const hit = list.find((item) => item.toLowerCase().includes(keyword.toLowerCase()))
    if (hit) return hit
  }
  return null
}

/** 小类推断入口 */
export function inferSubcategory(input: SubcategoryInput): string | null {
  const category = input.category?.trim()
  if (!category) return null
  if (subcategoriesOf(category).length === 0) return null

  const text = [input.name, input.params, input.package, input.value]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ')
    .toUpperCase()
  const pkg = (input.package ?? '').trim().toUpperCase()
  const isSmd = SMD_PACKAGE.test(pkg)

  switch (category) {
    case '电容': {
      if (text.includes('钽')) return pick(category, ['钽电容'])
      if (text.includes('铝电解') || text.includes('电解')) {
        return pick(category, isSmd ? ['贴片型铝电解电容'] : ['直插铝电解电容'])
      }
      if (text.includes('安规')) return pick(category, ['安规电容'])
      if (text.includes('CBB') || text.includes('聚丙烯')) return pick(category, ['聚丙烯膜电容'])
      if (text.includes('超级电容')) return pick(category, ['超级电容器'])
      if (text.includes('可调')) return pick(category, ['可调电容'])
      if (text.includes('瓷片')) return pick(category, ['直插瓷片电容'])
      if (text.includes('独石')) return pick(category, ['直插独石电容'])
      if (text.includes('薄膜')) return pick(category, ['薄膜电容'])
      if (text.includes('固态')) return pick(category, ['固态电容'])
      return isSmd ? pick(category, ['贴片电容']) : null
    }
    case '电阻': {
      if (text.includes('采样') || text.includes('分流')) return pick(category, ['电流采样电阻'])
      if (text.includes('排阻')) return pick(category, ['排阻'])
      if (text.includes('电位器') || text.includes('可调')) return pick(category, ['可调电阻'])
      if (text.includes('NTC')) return pick(category, ['NTC热敏电阻'])
      if (text.includes('PTC')) return pick(category, ['PTC热敏电阻'])
      if (text.includes('光敏')) return pick(category, ['光敏电阻'])
      if (text.includes('压敏')) return pick(category, ['压敏电阻'])
      if (text.includes('铝壳') || text.includes('瓷管') || text.includes('水泥')) {
        return pick(category, ['铝壳/瓷管电阻'])
      }
      if (text.includes('插件') || text.includes('轴向')) return pick(category, ['插件电阻'])
      if (text.includes('厚膜') || text.includes('薄膜') || text.includes('贴片')) {
        return pick(category, ['贴片电阻'])
      }
      return isSmd ? pick(category, ['贴片电阻']) : null
    }
    case '电感/线圈/变压器': {
      if (text.includes('磁珠')) return pick(category, ['磁珠'])
      if (text.includes('共模')) return pick(category, ['共模滤波器', '滤波器'])
      if (text.includes('变压器')) return pick(category, ['电源变压器', '变压器'])
      if (text.includes('一体成型')) return pick(category, ['一体成型电感'])
      if (text.includes('功率')) return pick(category, ['功率电感'])
      if (text.includes('色环') || text.includes('插件')) return pick(category, ['色环/插件电感'])
      if (text.includes('贴片') || isSmd) return pick(category, ['贴片电感'])
      return null
    }
    case '光电器件': {
      if (text.includes('RGB')) return pick(category, ['RGB LED'])
      if (text.includes('紫外') || text.includes('UV')) return pick(category, ['紫外线LED'])
      if (text.includes('红外发射')) return pick(category, ['红外发射管'])
      if (text.includes('接收头') || text.includes('IRM')) return pick(category, ['红外遥控接收头'])
      if (text.includes('光电二极管')) return pick(category, ['光电二极管'])
      if (text.includes('LED') || text.includes('发光')) return pick(category, ['发光二极管'])
      return null
    }
    case '连接器': {
      if (text.includes('TYPE-C') || text.includes('USB')) return pick(category, ['USB连接器'])
      if (text.includes('HDMI')) return pick(category, ['HDMI连接器'])
      if (text.includes('FPC') || text.includes('FFC')) return pick(category, ['FFC/FPC连接器'])
      if (text.includes('RJ45') || text.includes('以太网')) return pick(category, ['以太网连接器'])
      if (text.includes('SMA') || text.includes('射频') || text.includes('同轴')) {
        return pick(category, ['RF射频同轴连接器'])
      }
      if (text.includes('排母')) return pick(category, ['排母'])
      if (text.includes('排针') || text.includes('HDR') || /1X\d+P/.test(text)) {
        return pick(category, ['排针'])
      }
      if (text.includes('电池')) return pick(category, ['纽扣与条形电池连接器', '电池连接器'])
      if (text.includes('耳机') || text.includes('音频')) return pick(category, ['音频连接器'])
      if (text.includes('DC电源') || text.includes('DC-')) return pick(category, ['DC电源连接器'])
      if (text.includes('端子')) return pick(category, ['胶壳端子', '接线端子'])
      if (text.includes('针座')) return pick(category, ['线对板针座'])
      return null
    }
    case '按键/开关': {
      if (text.includes('轻触') || text.includes('按钮')) return pick(category, ['轻触开关'])
      if (text.includes('船型')) return pick(category, ['船型开关'])
      if (text.includes('滑动')) return pick(category, ['滑动开关'])
      if (text.includes('拨码')) return pick(category, ['拨码开关'])
      if (text.includes('编码器')) return pick(category, ['旋转编码器'])
      if (text.includes('编码')) return pick(category, ['旋转编码开关'])
      if (text.includes('锅仔')) return pick(category, ['锅仔片'])
      if (text.includes('按键')) return pick(category, ['按键开关'])
      return null
    }
    case '电源管理': {
      if (text.includes('LDO') || text.includes('线性稳压') || text.includes('压差')) {
        return pick(category, ['线性稳压器'])
      }
      if (text.includes('DC-DC') || text.includes('降压') || text.includes('升压') || text.includes('开关稳压')) {
        return pick(category, ['DC-DC电源芯片'])
      }
      if (text.includes('AC-DC') || text.includes('AC/DC')) return pick(category, ['AC-DC控制器'])
      if (text.includes('PFC') || text.includes('功率因数')) return pick(category, ['功率因数校正'])
      if (text.includes('基准')) return pick(category, ['电压基准芯片'])
      if (text.includes('快充') || text.includes('协议')) return pick(category, ['快充协议芯片'])
      if (text.includes('同步整流')) return pick(category, ['同步整流控制器'])
      return null
    }
    case '单片机/微控制器': {
      if (text.includes('MCU') || text.includes('单片机') || text.includes('STM32') || text.includes('ARM')) {
        return pick(category, ['单片机'])
      }
      if (text.includes('DSP')) return pick(category, ['数字信号处理器'])
      if (text.includes('FPGA') || text.includes('CPLD')) return pick(category, ['可编程逻辑器件'])
      return null
    }
    case 'ADC/DAC/数据转换': {
      if (text.includes('DAC') || text.includes('数模')) return pick(category, ['数模转换芯片DAC'])
      if (text.includes('ADC') || text.includes('模数') || text.includes('SAR')) {
        return pick(category, ['模数转换芯片ADC'])
      }
      return null
    }
    case '通信接口芯片': {
      if (text.includes('转串口') || text.includes('USB转') || text.includes('CH340')) {
        return pick(category, ['USB转换芯片'])
      }
      if (text.includes('RS-485') || text.includes('RS485')) return pick(category, ['RS-485'])
      if (text.includes('RS232') || text.includes('RS-232')) return pick(category, ['RS232芯片'])
      if (text.includes('CAN')) return pick(category, ['CAN收发器'])
      if (text.includes('以太网')) return pick(category, ['以太网收发器', '以太网控制器'])
      if (text.includes('隔离')) return pick(category, ['隔离式'])
      if (text.includes('USB')) return pick(category, ['USB转换芯片'])
      return null
    }
    case '振荡器/谐振器': {
      if (text.includes('TCXO') || text.includes('温补')) return pick(category, ['温度补偿晶体振荡器'])
      if (text.includes('有源') || text.includes('OSC')) return pick(category, ['有源晶振'])
      if (text.includes('谐振器')) return pick(category, ['陶瓷谐振器'])
      if (text.includes('晶振') || text.includes('晶体') || /MHZ|KHZ/.test(text)) {
        return pick(category, ['无源晶振'])
      }
      return null
    }
    case '磁珠/滤波器/EMI优化': {
      if (text.includes('共模')) return pick(category, ['共模滤波器'])
      if (text.includes('SAW') || text.includes('声表面')) return pick(category, ['声表面波滤波器'])
      if (text.includes('陶瓷')) return pick(category, ['陶瓷滤波器'])
      if (text.includes('磁珠')) return pick(category, ['磁珠'])
      if (text.includes('滤波') || text.includes('EMI')) return pick(category, ['EMI滤波器'])
      return null
    }
    case '三极管/MOS管/晶体管': {
      if (text.includes('TVS') || text.includes('ESD') || text.includes('浪涌') || text.includes('静电')) {
        return pick(category, ['静电和浪涌保护'])
      }
      if (text.includes('MOSFET') || text.includes('场效应')) return pick(category, ['场效应管'])
      if (text.includes('IGBT')) return pick(category, ['IGBT'])
      if (text.includes('晶闸管') || text.includes('可控硅')) return pick(category, ['晶闸管'])
      if (text.includes('达林顿')) return pick(category, ['达林顿'])
      if (text.includes('数字晶体管')) return pick(category, ['数字晶体管'])
      if (text.includes('三极管') || text.includes('BJT')) return pick(category, ['三极管(BJT)'])
      return null
    }
    default:
      return null
  }
}
