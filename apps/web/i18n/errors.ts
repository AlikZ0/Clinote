/**
 * Error sentences in the languages of the interface.
 *
 * Errors are raised in English, by the API and by the local core alike, and
 * neither knows which language the reader chose. So the sentence itself is the
 * key: the screen looks it up here. A message with a number in it, or one from
 * a newer server, falls back to the sentence for its code.
 *
 * `errors.test.ts` reads the source and fails when an error has no entry.
 */
import type { ErrorCode } from '@clinote/shared'
import type { Locale } from './index'

type Translations = Record<Exclude<Locale, 'en'>, string>

export const ERROR_MESSAGES: Record<string, Translations> = {
  'There is no room left in the cloud for this file.': {
    ru: 'В облаке не осталось места для этого файла.',
    hy: 'Ամպում այս ֆայլի համար տեղ չի մնացել։',
  },
  'That upload does not exist.': {
    ru: 'Такой загрузки нет.',
    hy: 'Այդպիսի վերբեռնում չկա։',
  },
  'The file arrived incomplete and was not kept.': {
    ru: 'Файл дошёл не полностью и не сохранён.',
    hy: 'Ֆայլը հասել է ոչ ամբողջությամբ և չի պահվել։',
  },
  'This file has not been uploaded yet.': {
    ru: 'Этот файл ещё не загружен в облако.',
    hy: 'Այս ֆայլը դեռ չի վերբեռնվել։',
  },
  'This file arrived damaged and was not saved.': {
    ru: 'Файл пришёл повреждённым и не сохранён.',
    hy: 'Ֆայլը հասել է վնասված և չի պահվել։',
  },
  'The connection was lost while a file was being transferred.': {
    ru: 'Связь прервалась во время передачи файла.',
    hy: 'Կապն ընդհատվեց ֆայլի փոխանցման ժամանակ։',
  },
  'A file could not be transferred. Clinote will try again.': {
    ru: 'Не удалось передать файл. Clinote попробует снова.',
    hy: 'Ֆայլը չհաջողվեց փոխանցել։ Clinote-ը կփորձի նորից։',
  },
  'Demo data can only be loaded into an empty dataset.': {
    ru: 'Демо-данные загружаются только в пустую базу.',
    hy: 'Դեմո տվյալները բեռնվում են միայն դատարկ բազայում։',
  },
  'Clinote needs local storage, which is unavailable in this browser mode.': {
    ru: 'Clinote нужно локальное хранилище, а в этом режиме браузера оно недоступно.',
    hy: 'Clinote-ին անհրաժեշտ է տեղային պահոց, որը հասանելի չէ դիտարկիչի այս ռեժիմում։',
  },
  'The restore did not complete and was rolled back. Your data has not changed.': {
    ru: 'Восстановление не завершилось и было отменено. Ваши данные не изменились.',
    hy: 'Վերականգնումը չավարտվեց և չեղարկվեց։ Ձեր տվյալները չեն փոխվել։',
  },
  'The import did not complete and was rolled back. Your data has not changed.': {
    ru: 'Импорт не завершился и был отменён. Ваши данные не изменились.',
    hy: 'Ներմուծումը չավարտվեց և չեղարկվեց։ Ձեր տվյալները չեն փոխվել։',
  },
  'Clinote could not open the local database on this device. Your data may need to be restored from a backup.':
    {
      ru: 'Clinote не смог открыть локальную базу на этом устройстве. Возможно, данные придётся восстановить из копии.',
      hy: 'Clinote-ը չկարողացավ բացել տեղային բազան այս սարքում։ Հնարավոր է՝ տվյալները պետք լինի վերականգնել պահուստային պատճենից։',
    },
  'Not enough storage on this device.': {
    ru: 'На этом устройстве не хватает места.',
    hy: 'Այս սարքում բավարար տեղ չկա։',
  },
  'This record no longer exists on this device.': {
    ru: 'Этой записи больше нет на этом устройстве.',
    hy: 'Այս գրառումն այլևս չկա այս սարքում։',
  },
  'This file is not stored on this device.': {
    ru: 'Этого файла нет на этом устройстве.',
    hy: 'Այս ֆայլը պահված չէ այս սարքում։',
  },
  'A change arrived in a format this version of Clinote cannot read.': {
    ru: 'Пришло изменение в формате, который эта версия Clinote не понимает.',
    hy: 'Ստացվել է փոփոխություն այնպիսի ձևաչափով, որը Clinote-ի այս տարբերակը չի կարդում։',
  },
  'The backup could not be downloaded. Nothing has been changed.': {
    ru: 'Не удалось скачать резервную копию. Ничего не изменилось.',
    hy: 'Չհաջողվեց ներբեռնել պահուստային պատճենը։ Ոչինչ չի փոխվել։',
  },
  'The downloaded backup is damaged. Nothing has been changed.': {
    ru: 'Скачанная копия повреждена. Ничего не изменилось.',
    hy: 'Ներբեռնված պատճենը վնասված է։ Ոչինչ չի փոխվել։',
  },
  'The backup could not be uploaded. Your data is unaffected.': {
    ru: 'Не удалось загрузить резервную копию. С вашими данными всё в порядке.',
    hy: 'Չհաջողվեց վերբեռնել պահուստային պատճենը։ Ձեր տվյալները չեն տուժել։',
  },
  'The backup could not be uploaded. Please try again.': {
    ru: 'Не удалось загрузить резервную копию. Попробуйте ещё раз.',
    hy: 'Չհաջողվեց վերբեռնել պահուստային պատճենը։ Փորձեք կրկին։',
  },
  'Clinote could not save a copy of your current data, so the import was not started.': {
    ru: 'Clinote не смог сохранить копию текущих данных, поэтому импорт не начат.',
    hy: 'Clinote-ը չկարողացավ պահպանել ընթացիկ տվյալների պատճենը, ուստի ներմուծումը չի սկսվել։',
  },
  'This backup is incomplete: some files are missing. Nothing was imported.': {
    ru: 'Копия неполная: не хватает файлов. Ничего не импортировано.',
    hy: 'Պատճենը թերի է․ որոշ ֆայլեր բացակայում են։ Ոչինչ չի ներմուծվել։',
  },
  'Choose a valid date and time.': {
    ru: 'Выберите правильные дату и время.',
    hy: 'Ընտրեք ճիշտ ամսաթիվ և ժամ։',
  },
  'Choose how long the appointment lasts.': {
    ru: 'Выберите длительность приёма.',
    hy: 'Ընտրեք այցի տևողությունը։',
  },
  'This appointment is no longer on this device.': {
    ru: 'Этой записи на приём больше нет на этом устройстве.',
    hy: 'Այս այցն այլևս չկա այս սարքում։',
  },
  'This appointment is already finished and cannot be changed.': {
    ru: 'Этот приём уже завершён, изменить его нельзя.',
    hy: 'Այս այցն արդեն ավարտված է և չի կարող փոփոխվել։',
  },
  'That conflict has already been resolved.': {
    ru: 'Это расхождение уже решено.',
    hy: 'Այս հակասությունն արդեն լուծված է։',
  },
  'A change could not be read with this passphrase.': {
    ru: 'Не удалось прочитать изменение с этой парольной фразой.',
    hy: 'Չհաջողվեց կարդալ փոփոխությունն այս գաղտնաբառով։',
  },
  'This account was set up without a recovery key.': {
    ru: 'Для этого аккаунта не создан ключ восстановления.',
    hy: 'Այս հաշիվը ստեղծվել է առանց վերականգնման բանալու։',
  },
  'That recovery key does not unlock this account.': {
    ru: 'Этот ключ восстановления не подходит к аккаунту.',
    hy: 'Այս վերականգնման բանալին չի բացում հաշիվը։',
  },
  'That passphrase does not unlock this account.': {
    ru: 'Эта парольная фраза не подходит к аккаунту.',
    hy: 'Այս գաղտնաբառը չի բացում հաշիվը։',
  },
  'This backup cannot be opened with this account key.': {
    ru: 'Эту копию нельзя открыть ключом этого аккаунта.',
    hy: 'Այս պատճենը հնարավոր չէ բացել այս հաշվի բանալիով։',
  },
  'Clinote could not reach the server. Your local data is unaffected.': {
    ru: 'Не удалось связаться с сервером. Локальные данные не пострадали.',
    hy: 'Չհաջողվեց կապվել սերվերի հետ։ Տեղային տվյալները չեն տուժել։',
  },
  'Something went wrong. Please try again.': {
    ru: 'Что-то пошло не так. Попробуйте ещё раз.',
    hy: 'Ինչ-որ բան սխալ գնաց։ Փորձեք կրկին։',
  },
  'Set up encryption before creating a workspace.': {
    ru: 'Сначала включите шифрование, затем создавайте рабочее пространство.',
    hy: 'Աշխատանքային տարածք ստեղծելուց առաջ միացրեք գաղտնագրումը։',
  },
  'This device does not hold the workspace key.': {
    ru: 'На этом устройстве нет ключа рабочего пространства.',
    hy: 'Այս սարքում չկա աշխատանքային տարածքի բանալին։',
  },
  'That person has not set up encryption yet.': {
    ru: 'Этот человек ещё не включил шифрование.',
    hy: 'Այս մարդը դեռ չի միացրել գաղտնագրումը։',
  },
  'This browser cannot receive push notifications. On iPhone, add Clinote to your Home Screen first.':
    {
      ru: 'Этот браузер не принимает уведомления. На iPhone сначала добавьте Clinote на экран «Домой».',
      hy: 'Այս դիտարկիչը չի կարող ծանուցումներ ստանալ։ iPhone-ում նախ ավելացրեք Clinote-ը հիմնական էկրանին։',
    },
  'Notifications are blocked for Clinote in this browser.': {
    ru: 'В этом браузере уведомления для Clinote заблокированы.',
    hy: 'Այս դիտարկիչում Clinote-ի ծանուցումներն արգելափակված են։',
  },
  'Unlock this device before changing the passphrase.': {
    ru: 'Разблокируйте устройство, прежде чем менять парольную фразу.',
    hy: 'Գաղտնաբառը փոխելուց առաջ ապակողպեք սարքը։',
  },
  'This file is empty.': { ru: 'Этот файл пустой.', hy: 'Այս ֆայլը դատարկ է։' },
  'This file is larger than 64 MB.': {
    ru: 'Этот файл больше 64 МБ.',
    hy: 'Այս ֆայլը մեծ է 64 ՄԲ-ից։',
  },
  'Only images and PDF files can be attached.': {
    ru: 'Прикреплять можно только изображения и PDF.',
    hy: 'Կարելի է կցել միայն պատկերներ և PDF ֆայլեր։',
  },
  'This file could not be saved on this device.': {
    ru: 'Не удалось сохранить этот файл на устройстве.',
    hy: 'Չհաջողվեց պահպանել այս ֆայլը սարքում։',
  },
  'Some of the details are missing or invalid.': {
    ru: 'Некоторые поля не заполнены или заполнены неверно.',
    hy: 'Որոշ դաշտեր լրացված չեն կամ սխալ են։',
  },
  'Too many attempts. Please wait a moment and try again.': {
    ru: 'Слишком много попыток. Подождите немного и попробуйте снова.',
    hy: 'Չափազանց շատ փորձեր։ Սպասեք մի փոքր և փորձեք կրկին։',
  },
  'That request is too large.': { ru: 'Слишком большой запрос.', hy: 'Հարցումը չափազանց մեծ է։' },
  'Cloud Backup is available with Clinote Pro.': {
    ru: 'Облачные копии доступны в Clinote Pro.',
    hy: 'Ամպային պատճենումը հասանելի է Clinote Pro-ում։',
  },
  'That backup is not on your account.': {
    ru: 'Этой копии нет в вашем аккаунте.',
    hy: 'Այս պատճենը ձեր հաշվում չէ։',
  },
  'This device is not registered on your account.': {
    ru: 'Это устройство не зарегистрировано в вашем аккаунте.',
    hy: 'Այս սարքը գրանցված չէ ձեր հաշվում։',
  },
  'This backup would exceed your storage. Remove an older backup and try again.': {
    ru: 'Для этой копии не хватает места в облаке. Удалите старую копию и попробуйте снова.',
    hy: 'Այս պատճենը կգերազանցի ձեր պահոցի ծավալը։ Ջնջեք հին պատճեն և փորձեք կրկին։',
  },
  'The backup did not finish uploading. Please try again.': {
    ru: 'Копия загрузилась не полностью. Попробуйте ещё раз.',
    hy: 'Պատճենը մինչև վերջ չվերբեռնվեց։ Փորձեք կրկին։',
  },
  'The upload is incomplete and was not kept.': {
    ru: 'Загрузка неполная, копия не сохранена.',
    hy: 'Վերբեռնումը թերի է և չի պահպանվել։',
  },
  'The backup arrived damaged and was not kept.': {
    ru: 'Копия пришла повреждённой и не сохранена.',
    hy: 'Պատճենը վնասված է հասել և չի պահպանվել։',
  },
  'That backup did not complete.': {
    ru: 'Эта копия не была завершена.',
    hy: 'Այս պատճենումը չի ավարտվել։',
  },
  'Encryption has not been set up for this account yet.': {
    ru: 'Для этого аккаунта ещё не включено шифрование.',
    hy: 'Այս հաշվի համար գաղտնագրումը դեռ միացված չէ։',
  },
  'Encryption is already set up for this account.': {
    ru: 'Для этого аккаунта шифрование уже включено.',
    hy: 'Այս հաշվի համար գաղտնագրումն արդեն միացված է։',
  },
  'An account with this email already exists. Try signing in instead.': {
    ru: 'Аккаунт с этой почтой уже есть. Попробуйте войти.',
    hy: 'Այս էլ. հասցեով հաշիվ արդեն կա։ Փորձեք մուտք գործել։',
  },
  'That email and password do not match an account.': {
    ru: 'Неверная почта или пароль.',
    hy: 'Սխալ էլ. հասցե կամ գաղտնաբառ։',
  },
  'Please sign in again.': { ru: 'Войдите ещё раз.', hy: 'Մուտք գործեք կրկին։' },
  'Your session was ended for security reasons. Please sign in again.': {
    ru: 'Сеанс завершён из соображений безопасности. Войдите ещё раз.',
    hy: 'Աշխատաշրջանն ավարտվել է անվտանգության նկատառումներով։ Մուտք գործեք կրկին։',
  },
  'Your session expired. Please sign in again.': {
    ru: 'Сеанс истёк. Войдите ещё раз.',
    hy: 'Աշխատաշրջանի ժամկետը լրացել է։ Մուտք գործեք կրկին։',
  },
  'Sign in to continue.': {
    ru: 'Войдите, чтобы продолжить.',
    hy: 'Մուտք գործեք՝ շարունակելու համար։',
  },
  'This reset link is no longer valid. Request a new one.': {
    ru: 'Эта ссылка для сброса больше не действует. Запросите новую.',
    hy: 'Վերականգնման այս հղումն այլևս վավեր չէ։ Պահանջեք նորը։',
  },
  'This account already published a different identity key.': {
    ru: 'Для этого аккаунта уже опубликован другой ключ.',
    hy: 'Այս հաշիվն արդեն հրապարակել է այլ բանալի։',
  },
  'This account has no identity key yet.': {
    ru: 'У этого аккаунта ещё нет ключа.',
    hy: 'Այս հաշիվը դեռ բանալի չունի։',
  },
  'Workspaces are part of Clinote Business.': {
    ru: 'Рабочие пространства входят в Clinote Business.',
    hy: 'Աշխատանքային տարածքները Clinote Business-ի մաս են։',
  },
  'Your plan does not include another workspace.': {
    ru: 'Ваш тариф не включает ещё одно рабочее пространство.',
    hy: 'Ձեր սակագինը չի ներառում ևս մեկ աշխատանքային տարածք։',
  },
  'That workspace id is already in use.': {
    ru: 'Такой идентификатор рабочего пространства уже занят.',
    hy: 'Աշխատանքային տարածքի այս նույնացուցիչն արդեն զբաղված է։',
  },
  'This workspace has reached the number of people its plan allows.': {
    ru: 'В этом рабочем пространстве уже максимум людей для тарифа.',
    hy: 'Այս աշխատանքային տարածքը հասել է սակագնով թույլատրված մարդկանց թվին։',
  },
  'That person is already a member of this workspace.': {
    ru: 'Этот человек уже в этом рабочем пространстве.',
    hy: 'Այս մարդն արդեն այս աշխատանքային տարածքի անդամ է։',
  },
  'This invitation is no longer valid. Ask for a new one.': {
    ru: 'Это приглашение больше не действует. Попросите новое.',
    hy: 'Այս հրավերն այլևս վավեր չէ։ Խնդրեք նորը։',
  },
  'This invitation has expired. Ask for a new one.': {
    ru: 'Срок приглашения истёк. Попросите новое.',
    hy: 'Հրավերի ժամկետը լրացել է։ Խնդրեք նորը։',
  },
  'This invitation was issued to a different email address.': {
    ru: 'Это приглашение выписано на другую почту.',
    hy: 'Այս հրավերը տրվել է այլ էլ. հասցեի։',
  },
  'That workspace no longer exists.': {
    ru: 'Этого рабочего пространства больше нет.',
    hy: 'Այս աշխատանքային տարածքն այլևս չկա։',
  },
  'That member was not found.': { ru: 'Участник не найден.', hy: 'Անդամը չի գտնվել։' },
  "The owner's role cannot be changed.": {
    ru: 'Роль владельца изменить нельзя.',
    hy: 'Սեփականատիրոջ դերը հնարավոր չէ փոխել։',
  },
  'The owner cannot be removed. Transfer the workspace first.': {
    ru: 'Владельца нельзя удалить. Сначала передайте рабочее пространство.',
    hy: 'Սեփականատիրոջը հնարավոր չէ հեռացնել։ Նախ փոխանցեք աշխատանքային տարածքը։',
  },
  'Nobody has granted you access to this workspace’s data yet.': {
    ru: 'Вам ещё не выдали доступ к данным этого рабочего пространства.',
    hy: 'Ձեզ դեռ չեն տրամադրել այս աշխատանքային տարածքի տվյալների հասանելիություն։',
  },
  'You need access to this workspace’s data before you can grant it.': {
    ru: 'Чтобы выдавать доступ, он сначала нужен вам самим.',
    hy: 'Հասանելիություն տրամադրելու համար նախ այն պետք է ունենաք դուք։',
  },
  'Your role cannot grant access.': {
    ru: 'Ваша роль не позволяет выдавать доступ.',
    hy: 'Ձեր դերը թույլ չի տալիս հասանելիություն տրամադրել։',
  },
  'Workspace not found.': {
    ru: 'Рабочее пространство не найдено.',
    hy: 'Աշխատանքային տարածքը չի գտնվել։',
  },
  'Your role in this workspace does not allow that.': {
    ru: 'Ваша роль в этом рабочем пространстве этого не позволяет.',
    hy: 'Ձեր դերն այս աշխատանքային տարածքում դա թույլ չի տալիս։',
  },
  'This workspace needs an active Clinote Business subscription.': {
    ru: 'Рабочему пространству нужна активная подписка Clinote Business.',
    hy: 'Աշխատանքային տարածքին անհրաժեշտ է Clinote Business-ի գործող բաժանորդագրություն։',
  },
  'Reminders are available with Clinote Pro.': {
    ru: 'Напоминания доступны в Clinote Pro.',
    hy: 'Հիշեցումները հասանելի են Clinote Pro-ում։',
  },
  'Push notifications are not configured on this server.': {
    ru: 'На этом сервере уведомления не настроены.',
    hy: 'Այս սերվերում ծանուցումները կարգավորված չեն։',
  },
  'Payments are not available on this server yet.': {
    ru: 'На этом сервере оплата пока недоступна.',
    hy: 'Այս սերվերում վճարումները դեռ հասանելի չեն։',
  },
  'That plan cannot be purchased.': {
    ru: 'Этот тариф нельзя купить.',
    hy: 'Այս սակագինը հնարավոր չէ գնել։',
  },
  'There is no subscription to cancel.': {
    ru: 'Нет подписки, которую можно отменить.',
    hy: 'Չեղարկելու բաժանորդագրություն չկա։',
  },
  'Cloud Sync is available with Clinote Pro.': {
    ru: 'Синхронизация доступна в Clinote Pro.',
    hy: 'Համաժամացումը հասանելի է Clinote Pro-ում։',
  },
  'A push must come from a single device.': {
    ru: 'Изменения должны приходить с одного устройства.',
    hy: 'Փոփոխությունները պետք է գան մեկ սարքից։',
  },
  'One of the changes is too large to sync.': {
    ru: 'Одно из изменений слишком велико для синхронизации.',
    hy: 'Փոփոխություններից մեկը չափազանց մեծ է համաժամացման համար։',
  },
  'Member not found': { ru: 'Участник не найден.', hy: 'Անդամը չի գտնվել։' },
  'The owner of an organization cannot be changed or removed': {
    ru: 'Владельца организации нельзя изменить или удалить.',
    hy: 'Կազմակերպության սեփականատիրոջը հնարավոր չէ փոխել կամ հեռացնել։',
  },
  'That organization slug is already in use': {
    ru: 'Такой адрес организации уже занят.',
    hy: 'Կազմակերպության այս հասցեն արդեն զբաղված է։',
  },
  'That domain is already in use': {
    ru: 'Этот домен уже занят.',
    hy: 'Այս տիրույթն արդեն զբաղված է։',
  },
  'This organization has reached the number of people its plan allows': {
    ru: 'В организации уже максимум людей для тарифа.',
    hy: 'Կազմակերպությունը հասել է սակագնով թույլատրված մարդկանց թվին։',
  },
  'That person is already a member of this organization': {
    ru: 'Этот человек уже состоит в организации.',
    hy: 'Այս մարդն արդեն կազմակերպության անդամ է։',
  },
  'That person already has an invitation waiting': {
    ru: 'Этому человеку уже отправлено приглашение.',
    hy: 'Այս մարդուն արդեն ուղարկված է հրավեր։',
  },
  'Invitation not found': { ru: 'Приглашение не найдено.', hy: 'Հրավերը չի գտնվել։' },
  'Organization not found': { ru: 'Организация не найдена.', hy: 'Կազմակերպությունը չի գտնվել։' },
  'You are not a member of this organization': {
    ru: 'Вы не состоите в этой организации.',
    hy: 'Դուք այս կազմակերպության անդամ չեք։',
  },
  'This device belongs to another account.': {
    ru: 'Это устройство принадлежит другому аккаунту.',
    hy: 'Այս սարքը պատկանում է այլ հաշվի։',
  },
  'Multiple devices are available with Clinote Pro.': {
    ru: 'Несколько устройств доступны в Clinote Pro.',
    hy: 'Մի քանի սարքերը հասանելի են Clinote Pro-ում։',
  },
  'That device is not on your account.': {
    ru: 'Этого устройства нет в вашем аккаунте.',
    hy: 'Այս սարքը ձեր հաշվում չէ։',
  },
  'This file is not a Clinote backup, or it is damaged.': {
    ru: 'Это не резервная копия Clinote, или файл повреждён.',
    hy: 'Սա Clinote-ի պահուստային պատճեն չէ, կամ ֆայլը վնասված է։',
  },
  'This backup was created by a newer version of Clinote. Please update the app.': {
    ru: 'Копия создана более новой версией Clinote. Обновите приложение.',
    hy: 'Պատճենը ստեղծվել է Clinote-ի ավելի նոր տարբերակով։ Թարմացրեք հավելվածը։',
  },
  'This backup is incomplete or damaged and was not restored.': {
    ru: 'Копия неполная или повреждена и не была восстановлена.',
    hy: 'Պատճենը թերի է կամ վնասված և չի վերականգնվել։',
  },
  'Clinote could not read one of the files for this backup. Nothing was written.': {
    ru: 'Clinote не смог прочитать один из файлов для копии. Копия не создана.',
    hy: 'Clinote-ը չկարողացավ կարդալ պատճենի ֆայլերից մեկը։ Պատճենը չի ստեղծվել։',
  },
  'This backup is missing part of its contents and cannot be opened.': {
    ru: 'В копии не хватает части содержимого, открыть её нельзя.',
    hy: 'Պատճենի մի մասը բացակայում է, այն հնարավոր չէ բացել։',
  },
  'This backup is damaged and cannot be opened.': {
    ru: 'Копия повреждена, открыть её нельзя.',
    hy: 'Պատճենը վնասված է, այն հնարավոր չէ բացել։',
  },
  'This backup was written in a format Clinote does not understand.': {
    ru: 'Копия записана в формате, который Clinote не понимает.',
    hy: 'Պատճենը գրված է Clinote-ին անհասկանալի ձևաչափով։',
  },
  'This backup is incomplete: some files are missing. Nothing was restored.': {
    ru: 'Копия неполная: не хватает файлов. Ничего не восстановлено.',
    hy: 'Պատճենը թերի է․ որոշ ֆայլեր բացակայում են։ Ոչինչ չի վերականգնվել։',
  },
}

/** What a code means when its sentence is not in the table above. */
export const CODE_MESSAGES: Record<ErrorCode, Record<Locale, string>> = {
  unauthenticated: {
    en: 'Sign in to continue.',
    ru: 'Войдите, чтобы продолжить.',
    hy: 'Մուտք գործեք՝ շարունակելու համար։',
  },
  forbidden: {
    en: 'You are not allowed to do that.',
    ru: 'У вас нет прав на это действие.',
    hy: 'Դուք այս գործողության իրավունք չունեք։',
  },
  not_found: { en: 'That was not found.', ru: 'Не найдено.', hy: 'Չի գտնվել։' },
  validation_failed: {
    en: 'Some of the details are missing or invalid.',
    ru: 'Некоторые поля не заполнены или заполнены неверно.',
    hy: 'Որոշ դաշտեր լրացված չեն կամ սխալ են։',
  },
  rate_limited: {
    en: 'Too many attempts. Please wait a moment and try again.',
    ru: 'Слишком много попыток. Подождите немного и попробуйте снова.',
    hy: 'Չափազանց շատ փորձեր։ Սպասեք մի փոքր և փորձեք կրկին։',
  },
  network_unavailable: {
    en: 'Clinote could not reach the server. Your local data is unaffected.',
    ru: 'Не удалось связаться с сервером. Локальные данные не пострадали.',
    hy: 'Չհաջողվեց կապվել սերվերի հետ։ Տեղային տվյալները չեն տուժել։',
  },
  internal: {
    en: 'Something went wrong. Please try again.',
    ru: 'Что-то пошло не так. Попробуйте ещё раз.',
    hy: 'Ինչ-որ բան սխալ գնաց։ Փորձեք կրկին։',
  },
  feature_not_available: {
    en: 'Your plan does not include this.',
    ru: 'Это не входит в ваш тариф.',
    hy: 'Սա ձեր սակագնի մեջ չի մտնում։',
  },
  device_limit_reached: {
    en: 'Your account has reached its device limit. Remove a device you no longer use.',
    ru: 'Достигнут предел устройств. Удалите устройство, которым больше не пользуетесь.',
    hy: 'Հասել եք սարքերի սահմանաչափին։ Հեռացրեք այն սարքը, որն այլևս չեք օգտագործում։',
  },
  storage_limit_reached: {
    en: 'This backup would exceed your storage. Remove an older backup and try again.',
    ru: 'Для этой копии не хватает места в облаке. Удалите старую копию и попробуйте снова.',
    hy: 'Այս պատճենը կգերազանցի ձեր պահոցի ծավալը։ Ջնջեք հին պատճեն և փորձեք կրկին։',
  },
  member_limit_reached: {
    en: 'This workspace has reached the number of people its plan allows.',
    ru: 'В этом рабочем пространстве уже максимум людей для тарифа.',
    hy: 'Այս աշխատանքային տարածքը հասել է սակագնով թույլատրված մարդկանց թվին։',
  },
  workspace_limit_reached: {
    en: 'Your plan does not include another workspace.',
    ru: 'Ваш тариф не включает ещё одно рабочее пространство.',
    hy: 'Ձեր սակագինը չի ներառում ևս մեկ աշխատանքային տարածք։',
  },
  storage_quota_exceeded: {
    en: 'Not enough storage on this device.',
    ru: 'На этом устройстве не хватает места.',
    hy: 'Այս սարքում բավարար տեղ չկա։',
  },
  storage_unavailable: {
    en: 'Clinote needs local storage, which is unavailable in this browser mode.',
    ru: 'Clinote нужно локальное хранилище, а в этом режиме браузера оно недоступно.',
    hy: 'Clinote-ին անհրաժեշտ է տեղային պահոց, որը հասանելի չէ դիտարկիչի այս ռեժիմում։',
  },
  database_corrupted: {
    en: 'Clinote could not open the local database on this device. Your data may need to be restored from a backup.',
    ru: 'Clinote не смог открыть локальную базу на этом устройстве. Возможно, данные придётся восстановить из копии.',
    hy: 'Clinote-ը չկարողացավ բացել տեղային բազան այս սարքում։ Հնարավոր է՝ տվյալները պետք լինի վերականգնել պահուստային պատճենից։',
  },
  backup_invalid_format: {
    en: 'This file is not a Clinote backup, or it is damaged.',
    ru: 'Это не резервная копия Clinote, или файл повреждён.',
    hy: 'Սա Clinote-ի պահուստային պատճեն չէ, կամ ֆայլը վնասված է։',
  },
  backup_checksum_mismatch: {
    en: 'This backup is damaged and cannot be opened.',
    ru: 'Копия повреждена, открыть её нельзя.',
    hy: 'Պատճենը վնասված է, այն հնարավոր չէ բացել։',
  },
  backup_version_unsupported: {
    en: 'This backup was created by a newer version of Clinote. Please update the app.',
    ru: 'Копия создана более новой версией Clinote. Обновите приложение.',
    hy: 'Պատճենը ստեղծվել է Clinote-ի ավելի նոր տարբերակով։ Թարմացրեք հավելվածը։',
  },
  restore_failed: {
    en: 'The restore did not complete and was rolled back. Your data has not changed.',
    ru: 'Восстановление не завершилось и было отменено. Ваши данные не изменились.',
    hy: 'Վերականգնումը չավարտվեց և չեղարկվեց։ Ձեր տվյալները չեն փոխվել։',
  },
  decryption_failed: {
    en: 'This could not be decrypted on this device.',
    ru: 'Не удалось расшифровать данные на этом устройстве.',
    hy: 'Չհաջողվեց վերծանել տվյալներն այս սարքում։',
  },
  key_unavailable: {
    en: 'The encryption key is not available on this device.',
    ru: 'Ключ шифрования недоступен на этом устройстве.',
    hy: 'Գաղտնագրման բանալին հասանելի չէ այս սարքում։',
  },
  sync_conflict: {
    en: 'This was changed on two devices.',
    ru: 'Это изменили на двух устройствах.',
    hy: 'Սա փոխվել է երկու սարքում։',
  },
  invite_invalid: {
    en: 'This invitation is no longer valid. Ask for a new one.',
    ru: 'Это приглашение больше не действует. Попросите новое.',
    hy: 'Այս հրավերն այլևս վավեր չէ։ Խնդրեք նորը։',
  },
  workspace_key_unavailable: {
    en: 'Nobody has granted you access to this workspace’s data yet.',
    ru: 'Вам ещё не выдали доступ к данным этого рабочего пространства.',
    hy: 'Ձեզ դեռ չեն տրամադրել այս աշխատանքային տարածքի տվյալների հասանելիություն։',
  },
}

export function translateError(code: ErrorCode, message: string, locale: Locale): string {
  // Some errors are raised with a code and nothing to say. The code is not a
  // sentence, in any language.
  if (!message || message === code) return CODE_MESSAGES[code][locale]
  if (locale === 'en') return message
  return ERROR_MESSAGES[message]?.[locale] ?? CODE_MESSAGES[code][locale]
}
