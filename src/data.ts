import type { Chapter, ManualModel, ManualState } from './types';

export const initialModels: ManualModel[] = [
  {
    id: 'x1',
    name: 'AeroSense X1',
    shortName: 'X1',
    code: 'AS-X1',
    color: '#496c5b',
    tint: '#e6eee9',
    description: '标准续航版本，面向日常巡检。',
    revision: 'R2',
  },
  {
    id: 'x1-pro',
    name: 'AeroSense X1 Pro',
    shortName: 'X1 Pro',
    code: 'AS-X1P',
    color: '#c66743',
    tint: '#f8e9e2',
    description: '专业传感器与长续航套件。',
    revision: 'R4',
  },
  {
    id: 'x3',
    name: 'AeroSense X3',
    shortName: 'X3',
    code: 'AS-X3',
    color: '#526fa5',
    tint: '#e7ecf7',
    description: '三云台行业版本，支持扩展模块。',
    revision: 'R1',
  },
];

export const initialChapters: Chapter[] = [
  {
    id: 'overview',
    title: '产品概览',
    summary: '了解设备的主要能力、部件构成与安全标识。',
    blocks: [
      {
        id: 'p-overview',
        type: 'paragraph',
        body: 'AeroSense 系列是一款面向室内外巡检任务的高精度感知设备。开箱后请先核对型号铭牌，并完整阅读本手册中的安全说明。',
      },
      {
        id: 'c-pro-kit',
        type: 'condition',
        title: '专业版随箱附件',
        body: 'X1 Pro 额外包含高精度校准支架、备用桨叶与 65W 快充适配器。首次使用前，请将校准支架安装至机身底部。',
        models: ['x1-pro'],
      },
      {
        id: 'callout-safety',
        type: 'callout',
        title: '飞行前检查',
        body: '确认桨叶无裂纹、电池卡扣锁定，并在开阔区域完成指南针校准。',
        tone: 'warning',
      },
    ],
  },
  {
    id: 'setup',
    title: '快速开始',
    summary: '从开箱到首次起飞，约需 12 分钟。',
    blocks: [
      {
        id: 's-battery',
        type: 'steps',
        title: '安装电池并开机',
        body: '沿机身尾部导轨推入电池，听到卡扣声后短按电源键查看电量。',
        items: [
          '将电池触点朝向机身内部，沿导轨平稳推入。',
          '短按电源键，确认四颗指示灯依次亮起。',
          '长按电源键 2 秒，设备发出提示音后完成开机。',
        ],
      },
      {
        id: 'c-first-flight',
        type: 'condition',
        title: 'X3 首次配对',
        body: 'X3 出厂时处于运输模式。首次开机后，请同时按住云台复位键与电源键 3 秒，指示灯转为蓝色即表示运输模式已解除。',
        models: ['x3'],
      },
      {
        id: 'p-connect',
        type: 'paragraph',
        body: '打开 AeroSense 应用，保持手机与设备距离小于 1 米。设备名称会显示在“附近设备”列表中，按屏幕提示完成连接。',
      },
    ],
  },
  {
    id: 'operation',
    title: '设备操作',
    summary: '掌握云台控制、智能跟随与任务录制。',
    blocks: [
      {
        id: 's-gimbal',
        type: 'steps',
        title: '云台控制',
        body: '使用应用右侧摇杆调整镜头朝向。松开摇杆后，云台将保持当前指向。',
        items: [
          '轻推摇杆，将镜头调整至任务起始角度。',
          '双指缩放画面，设置合适的取景范围。',
          '长按回中键，让云台回到水平正前方。',
        ],
      },
      {
        id: 'c-pro-follow',
        type: 'condition',
        title: '增强型智能跟随',
        body: 'X1 Pro 支持基于热成像目标的多目标跟随。在画面中框选目标后，可选择“持续跟随”或“围绕观察”；最多同时锁定 3 个目标。',
        models: ['x1-pro'],
      },
      {
        id: 'c-x3-module',
        type: 'condition',
        title: '外接模块热插拔',
        body: 'X3 可在关机状态下更换探照与扩音模块。安装前请擦净金属触点，锁紧两侧固定螺丝后再开机识别。',
        models: ['x3'],
      },
      {
        id: 'callout-storage',
        type: 'callout',
        title: '存储提示',
        body: '任务录制期间请勿拔出存储卡。单次录制超过 30 分钟时，建议使用 U3 或更高规格的存储卡。',
        tone: 'tip',
      },
    ],
  },
  {
    id: 'maintenance',
    title: '维护与保养',
    summary: '正确的日常维护可延长设备使用寿命。',
    blocks: [
      {
        id: 'p-clean',
        type: 'paragraph',
        body: '每次任务结束后，使用柔软干布清洁机身与镜头。请勿使用含酒精或溶剂的清洁剂，避免液体进入散热孔。',
      },
      {
        id: 'c-pro-battery',
        type: 'condition',
        title: '专业版电池维护',
        body: '若超过 10 天不使用 X1 Pro，请将智能电池放电至 50%–60% 后单独存放，并每 3 个月进行一次完整充放电。',
        models: ['x1-pro'],
      },
      {
        id: 'callout-service',
        type: 'callout',
        title: '年度检查',
        body: '累计飞行 200 小时或每 12 个月，请将设备送至授权服务中心完成结构与传感器校准。',
        tone: 'note',
      },
    ],
  },
];

export const initialState: ManualState = {
  meta: {
    title: 'AeroSense 系列用户手册',
    family: 'AeroSense 系列',
    version: 'v3.2',
    revision: '24',
    owner: '林默',
    updatedAt: '今天 10:42',
  },
  models: initialModels,
  chapters: initialChapters,
};

export const blockLabels = {
  paragraph: '段落',
  steps: '操作步骤',
  callout: '提示框',
  condition: '条件片段',
} as const;
