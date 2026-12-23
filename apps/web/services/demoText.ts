/**
 * The words of the demo clinic (see `demoData.ts`).
 *
 * Kept out of the interface catalogues: these are records, not interface.
 */
import type { Locale } from '~/i18n'
import type { DemoImage } from './demoData'

export type VisitKind =
  'checkup' | 'cleaning' | 'filling' | 'crown' | 'implant' | 'whitening' | 'consultation'

interface DemoPerson {
  firstName: string
  lastName: string
  notes?: string
  works: { title: string; description: string; images?: DemoImage[] }[]
}

interface DemoText {
  people: DemoPerson[]
  visits: Record<VisitKind, string>
}

export const DEMO_TEXT: Record<Locale, DemoText> = {
  en: {
    people: [
      {
        firstName: 'Mariam',
        lastName: 'Sargsyan',
        notes: 'Allergic to penicillin. Prefers mornings.',
        works: [
          {
            title: 'Implant, tooth 36',
            description: 'Implant placed. Stable, healing on schedule. Crown next.',
            images: ['xray'],
          },
          { title: 'Panoramic x-ray', description: 'Taken before planning the implant.' },
        ],
      },
      {
        firstName: 'David',
        lastName: 'Petrosyan',
        works: [
          {
            title: 'Zirconia crown, tooth 11',
            description: 'Shade A2. Temporary crown fitted.',
            images: ['before', 'after'],
          },
        ],
      },
      {
        firstName: 'Elena',
        lastName: 'Morozova',
        notes: 'Sensitive teeth. Use warm water.',
        works: [{ title: 'Professional cleaning', description: 'Ultrasound and polishing.' }],
      },
      {
        firstName: 'Narek',
        lastName: 'Hakobyan',
        works: [{ title: 'Whitening', description: 'Shade A3 to A1 in two sessions.' }],
      },
      {
        firstName: 'Sofia',
        lastName: 'Grigoryan',
        works: [{ title: 'Filling, tooth 26', description: 'Composite, two surfaces.' }],
      },
      {
        firstName: 'Arman',
        lastName: 'Vardanyan',
        notes: 'Afraid of injections. Allow extra time.',
        works: [{ title: 'Root canal, tooth 46', description: 'Three canals. Filling next.' }],
      },
      {
        firstName: 'Olga',
        lastName: 'Belova',
        works: [{ title: 'Yearly check-up', description: 'No new cavities.' }],
      },
      {
        firstName: 'Tigran',
        lastName: 'Avetisyan',
        works: [{ title: 'Treatment plan', description: 'Two implants, upper left.' }],
      },
      { firstName: 'Anna', lastName: 'Karapetyan', works: [] },
      { firstName: 'Levon', lastName: 'Danielyan', works: [] },
    ],
    visits: {
      checkup: 'Check-up',
      cleaning: 'Cleaning',
      filling: 'Filling',
      crown: 'Crown fitting',
      implant: 'Implant',
      whitening: 'Whitening',
      consultation: 'First consultation',
    },
  },
  ru: {
    people: [
      {
        firstName: 'Мариам',
        lastName: 'Саргсян',
        notes: 'Аллергия на пенициллин. Удобнее утром.',
        works: [
          {
            title: 'Имплант, зуб 36',
            description: 'Имплант установлен. Стабилен, заживает по плану. Далее коронка.',
            images: ['xray'],
          },
          { title: 'Панорамный снимок', description: 'Сделан перед планированием импланта.' },
        ],
      },
      {
        firstName: 'Давид',
        lastName: 'Петросян',
        works: [
          {
            title: 'Циркониевая коронка, зуб 11',
            description: 'Оттенок A2. Установлена временная коронка.',
            images: ['before', 'after'],
          },
        ],
      },
      {
        firstName: 'Елена',
        lastName: 'Морозова',
        notes: 'Чувствительные зубы. Использовать тёплую воду.',
        works: [{ title: 'Профессиональная чистка', description: 'Ультразвук и полировка.' }],
      },
      {
        firstName: 'Нарек',
        lastName: 'Акопян',
        works: [{ title: 'Отбеливание', description: 'С оттенка A3 до A1 за два сеанса.' }],
      },
      {
        firstName: 'София',
        lastName: 'Григорян',
        works: [{ title: 'Пломба, зуб 26', description: 'Композит, две поверхности.' }],
      },
      {
        firstName: 'Арман',
        lastName: 'Варданян',
        notes: 'Боится уколов. Закладывать больше времени.',
        works: [{ title: 'Лечение каналов, зуб 46', description: 'Три канала. Далее пломба.' }],
      },
      {
        firstName: 'Ольга',
        lastName: 'Белова',
        works: [{ title: 'Ежегодный осмотр', description: 'Нового кариеса нет.' }],
      },
      {
        firstName: 'Тигран',
        lastName: 'Аветисян',
        works: [{ title: 'План лечения', description: 'Два импланта, сверху слева.' }],
      },
      { firstName: 'Анна', lastName: 'Карапетян', works: [] },
      { firstName: 'Левон', lastName: 'Даниелян', works: [] },
    ],
    visits: {
      checkup: 'Осмотр',
      cleaning: 'Чистка',
      filling: 'Пломба',
      crown: 'Установка коронки',
      implant: 'Имплантация',
      whitening: 'Отбеливание',
      consultation: 'Первая консультация',
    },
  },
  hy: {
    people: [
      {
        firstName: 'Մարիամ',
        lastName: 'Սարգսյան',
        notes: 'Ալերգիա պենիցիլինից։ Նախընտրում է առավոտյան ժամերը։',
        works: [
          {
            title: 'Իմպլանտ, ատամ 36',
            description: 'Իմպլանտը տեղադրված է։ Կայուն է, ապաքինվում է ըստ պլանի։ Հաջորդը՝ պսակ։',
            images: ['xray'],
          },
          {
            title: 'Համայնապատկերային նկար',
            description: 'Արվել է իմպլանտի պլանավորումից առաջ։',
          },
        ],
      },
      {
        firstName: 'Դավիթ',
        lastName: 'Պետրոսյան',
        works: [
          {
            title: 'Ցիրկոնե պսակ, ատամ 11',
            description: 'Երանգ A2։ Տեղադրված է ժամանակավոր պսակ։',
            images: ['before', 'after'],
          },
        ],
      },
      {
        firstName: 'Ելենա',
        lastName: 'Մորոզովա',
        notes: 'Զգայուն ատամներ։ Օգտագործել տաք ջուր։',
        works: [{ title: 'Մասնագիտական մաքրում', description: 'Ուլտրաձայն և փայլեցում։' }],
      },
      {
        firstName: 'Նարեկ',
        lastName: 'Հակոբյան',
        works: [{ title: 'Սպիտակեցում', description: 'A3 երանգից A1՝ երկու այցով։' }],
      },
      {
        firstName: 'Սոֆյա',
        lastName: 'Գրիգորյան',
        works: [{ title: 'Ատամնալիցք, ատամ 26', description: 'Կոմպոզիտ, երկու մակերես։' }],
      },
      {
        firstName: 'Արման',
        lastName: 'Վարդանյան',
        notes: 'Վախենում է ներարկումից։ Նախատեսել ավելի շատ ժամանակ։',
        works: [
          { title: 'Խողովակների բուժում, ատամ 46', description: 'Երեք խողովակ։ Հաջորդը՝ լիցք։' },
        ],
      },
      {
        firstName: 'Օլգա',
        lastName: 'Բելովա',
        works: [{ title: 'Տարեկան զննում', description: 'Նոր կարիես չկա։' }],
      },
      {
        firstName: 'Տիգրան',
        lastName: 'Ավետիսյան',
        works: [{ title: 'Բուժման պլան', description: 'Երկու իմպլանտ՝ վերևի ձախ կողմում։' }],
      },
      { firstName: 'Աննա', lastName: 'Կարապետյան', works: [] },
      { firstName: 'Լևոն', lastName: 'Դանիելյան', works: [] },
    ],
    visits: {
      checkup: 'Զննում',
      cleaning: 'Մաքրում',
      filling: 'Ատամնալիցք',
      crown: 'Պսակի տեղադրում',
      implant: 'Իմպլանտացիա',
      whitening: 'Սպիտակեցում',
      consultation: 'Առաջին խորհրդատվություն',
    },
  },
}
