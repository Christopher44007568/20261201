import type { DocVersion } from './types.js';

/** 当前待发布版本 v2.0 */
export const docV2: DocVersion = {
  version: 'v2.0',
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
          text: '当您按照注册页面提示填写信息、阅读并同意本协议且完成全部注册程序后，即表示您已充分阅读、理解并接受本协议的全部内容。若您不同意本协议，请立即停止注册或使用。',
          footnoteIds: ['fn1'],
          lines: 4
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
          text: '不得冒用他人身份注册账号\n不得将账号出借、转让或售卖给第三方\n不得利用账号从事任何违反法律法规的活动\n不得利用自动化工具批量注册或操控账号',
          lines: 5
        },
        {
          id: 's2-b3',
          type: 'paragraph',
          text: '因您主动泄露账号信息或遭受他人攻击、诈骗等行为导致的损失，由您自行承担；我们仅在存在故意或重大过失时依法承担责任。',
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
          text: '您授予我们一项全球范围内、免费的、非独占、可转授权的使用许可，用于为您提供存储、同步、展示服务以及改进产品体验。',
          footnoteIds: ['fn2'],
          lines: 3
        },
        {
          id: 's3-b3',
          type: 'paragraph',
          text: '如第三方主张您的内容侵权，我们有权在通知您后删除相关内容，具体流程见帮助中心。',
          linkIds: ['lk2'],
          lines: 2
        },
        {
          id: 's3-b4',
          type: 'note',
          text: '说明：您可以通过内容导出功能随时取回您的全部笔记内容。',
          linkIds: ['lk4'],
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
          text: '我们仅在为提供服务所必需的期间内保存您的个人信息；账号注销后，我们将在十五日内删除或匿名化您的个人信息，法律另有规定的除外。',
          footnoteIds: ['fn3'],
          lines: 3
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
          text: '本协议的订立、执行与解释均适用中华人民共和国法律。争议应首先友好协商解决；协商不成的，提交上海仲裁委员会仲裁。',
          lines: 3
        }
      ]
    },
    {
      id: 's6',
      title: '联系我们',
      level: 1,
      blocks: [
        {
          id: 's6-b1',
          type: 'paragraph',
          text: '如对本协议有任何疑问，可通过帮助中心或客服邮箱与我们联系，我们将在十五个工作日内回复。',
          linkIds: ['lk2'],
          lines: 2
        }
      ]
    }
  ],
  footnotes: [
    { id: 'fn1', text: '注册程序可能因产品版本不同而略有差异，以实际页面为准。' },
    { id: 'fn2', text: '该许可在您删除内容或注销账号后终止，法律要求保留的除外。' },
    { id: 'fn3', text: '匿名化处理后的数据不再属于个人信息，可用于统计分析。' }
  ],
  links: [
    { id: 'lk1', label: '账号设置页', url: 'https://example.com/settings' },
    { id: 'lk2', label: '帮助中心', url: 'https://example.com/help' },
    { id: 'lk3', label: '《隐私政策》', url: 'https://example.com/privacy' },
    { id: 'lk4', label: '内容导出功能说明', url: 'https://example.com/help/export' }
  ]
};
