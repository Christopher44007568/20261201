import type { EngineInput } from '../engine/types';

/**
 * 内置示例:多层表头(中英混合、全角字符、缩略词、单位)、
 * 目标 Schema(含别名传递与循环、复合字段、一目标多来源)。
 */
export const sampleInput: EngineInput = {
  headers: [
    { id: 'h1', path: ['基本信息', '姓名'], sample: ' 张三 ' },
    { id: 'h2', path: ['基本信息', 'Ａｇｅ'], sample: '３４' },
    { id: 'h3', path: ['订单', 'QTY（克）'], sample: '500' },
    { id: 'h4', path: ['订单', '数量（个）'], sample: '1200' },
    { id: 'h5', path: ['订单', '下单日期'], sample: '2024年3月5日' },
    { id: 'h6', path: ['地址', '省'], sample: '浙江省' },
    { id: 'h7', path: ['地址', '市'], sample: '杭州市' },
    { id: 'h8', path: ['地址', '详细街道'], sample: '文三路 100 号' },
    { id: 'h9', path: ['Contact', 'Phone No.'], sample: '138-0000-0000' },
    { id: 'h10', path: ['Contact', '备用电话'], sample: '0571-88888888' },
    { id: 'h11', path: ['备注', '昵称'], sample: '小李' },
  ],
  targets: [
    { id: 't_name', name: 'customer_name', aliases: ['姓名', '客户名称'], type: 'string', required: true },
    { id: 't_age', name: 'age', aliases: ['年龄'], type: 'number' },
    { id: 't_qty', name: 'quantity', aliases: ['qty', '数量'], type: 'number', unit: 'kg', required: true },
    { id: 't_date', name: 'order_date', aliases: ['下单日期', '订单日期'], type: 'date' },
    {
      id: 't_addr',
      name: 'full_address',
      aliases: ['省', '市', '详细街道', '地址'],
      type: 'string',
      composite: { separator: ' ' },
    },
    { id: 't_phone', name: 'phone', aliases: ['电话', '联系电话', 'Phone'], type: 'string' },
    { id: 't_nick', name: 'nickname', aliases: ['昵称'], type: 'string' },
    { id: 't_email', name: 'email', aliases: ['邮箱', '电子邮件'], type: 'string' },
  ],
  vocab: {
    abbreviations: {
      qty: 'quantity',
      no: 'number',
      addr: 'address',
      tel: 'phone',
    },
    synonyms: [
      ['姓名', 'name', 'customer_name'],
      ['年龄', 'age'],
      ['数量', 'quantity'],
      ['电话', 'phone', '联系电话'],
      ['省', 'province'],
      ['市', 'city'],
      ['昵称', '网名'],
      ['网名', 'nickname'],
      ['nickname', '昵称'],
    ],
    units: {
      kg: { 千克: 1, 公斤: 1, g: 0.001, 克: 0.001 },
      count: { 个: 1, 件: 1, pcs: 1 },
    },
  },
};
