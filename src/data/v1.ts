import type { DocVersion } from './types.js';

/** 上一发布版本 v1.2 */
export const docV1: DocVersion = {
  version: 'v1.2',
  title: '星图笔记 用户服务协议',
  sections: [
    {
      id: 's1',
      title: '总则',
      level: 1,
      blocks: [
        {
          id: 's1-b1',
          type: 'paragraph',
          text: '本协议由用户（下称"您"）与星图笔记运营方（下称"我们"）共同缔结。您在注册、登录或使用星图笔记服务前，应当仔细阅读并充分理解本协议全部内容。',
          lines: 3
        },
        {
          id: 's1-b2',
          type: 'paragraph',
          text: '当您按照注册页面提示填写信息、阅读并同意本协议且完成全部注册程序后，即表示您已充分阅读、理解并接受本协议的全部内容。',
          footnoteIds: ['fn1'],
          lines: 3
        },
        {
          id: 's1-b3',
          type: 'note',
          text: '提示：本协议中免除或限制责任的条款，将以加粗、下划线等显著方式提请您注意。',
          lines: 2
        }
      ]
    },
    {
      id: 's2',
      title: '账号注册与使用',
      level: 1,
      blocks: [
        {
          id: 's2-b1',
          type: 'paragraph',
          text: '您承诺以真实、准确、合法的信息注册账号，并在信息发生变更时及时更新。注册信息详见账号设置页。',
          linkIds: ['lk1'],
          lines: 3
        },
        {
          id: 's2-b2',
          type: 'list',
          text: '不得冒用他人身份注册账号\n不得将账号出借、转让或售卖给第三方\n不得利用账号从事任何违反法律法规的活动',
          lines: 4
        },
        {
          id: 's2-b3',
          type: 'paragraph',
          text: '因您主动泄露账号信息或遭受他人攻击、诈骗等行为导致的损失，由您自行承担，我们在法律允许范围内不承担责任。',
          lines: 3
        }
      ]
    },
    {
      id: 's3',
      title: '用户内容与版权',
      level: 1,
      blocks: [
        {
          id: 's3-b1',
          type: 'paragraph',
          text: '您在星图笔记中创建、上传的笔记、图片等内容，其知识产权归您或原权利人所有。',
          lines: 2
        },
        {
          id: 's3-b2',
          type: 'paragraph',
          text: '您授予我们一项全球范围内、免费的、非独占的使用许可，仅用于为您提供存储、同步与展示服务。',
          footnoteIds: ['fn2'],
          lines: 3
        },
        {
          id: 's3-b3',
          type: 'paragraph',
          text: '如第三方主张您的内容侵权，我们有权在通知您后删除相关内容，具体流程见帮助中心。',
          linkIds: ['lk2'],
          lines: 2
        }
      ]
    },
    {
      id: 's4',
      title: '隐私与数据',
      level: 1,
      blocks: [
        {
          id: 's4-b1',
          type: 'paragraph',
          text: '我们按照《隐私政策》收集、使用与保护您的个人信息。隐私政策是本协议不可分割的组成部分。',
          linkIds: ['lk3'],
          lines: 2
        },
        {
          id: 's4-b2',
          type: 'paragraph',
          text: '我们仅在为提供服务所必需的期间内保存您的个人信息，法律另有规定的除外。',
          lines: 2
        }
      ]
    },
    {
      id: 's5',
      title: '责任限制与争议解决',
      level: 1,
      blocks: [
        {
          id: 's5-b1',
          type: 'paragraph',
          text: '在适用法律允许的最大范围内，我们对间接、偶然、惩罚性损害不承担责任。',
          lines: 2
        },
        {
          id: 's5-b2',
          type: 'paragraph',
          text: '本协议的订立、执行与解释均适用中华人民共和国法律。争议由我们住所地人民法院管辖。',
          lines: 3
        }
      ]
    }
  ],
  footnotes: [
    { id: 'fn1', text: '注册程序可能因产品版本不同而略有差异，以实际页面为准。' },
    { id: 'fn2', text: '该许可在您删除内容或注销账号后终止，法律要求保留的除外。' }
  ],
  links: [
    { id: 'lk1', label: '账号设置页', url: 'https://example.com/settings' },
    { id: 'lk2', label: '帮助中心：侵权处理流程', url: 'https://example.com/help/takedown' },
    { id: 'lk3', label: '《隐私政策》', url: 'https://example.com/privacy' }
  ]
};
