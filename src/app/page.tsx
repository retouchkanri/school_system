import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Brain,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  HeartHandshake,
  MapPin,
  Moon,
  Phone,
  PlayCircle,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Utensils,
} from "lucide-react";
import SiteHeader from "@/components/site-header";
import HomeHero, { type Slide } from "@/components/home/home-hero";
import Reveal from "@/components/home/reveal";
import Counter from "@/components/home/counter";
import PhotoMarquee from "@/components/home/photo-marquee";
import AdminStepsAccordion, { type AdminStepGroup } from "@/components/home/admin-steps-accordion";
import SectionHeading from "@/components/home/section-heading";
import { OfficialLinkChips } from "@/components/home/official-site-links";
import { KOUTOU_IMAGES, KOUTOU_DETAIL, KOUTOU_FUTURE, SENMON_IMAGES } from "@/lib/site-images";
import { OFFICIAL_SITES, OFFICIAL_SITE_LIST, officialUrl, openCampusUrl } from "@/lib/official-sites";

/* ============ セクションデータ ============ */

const HERO_SLIDES: Slide[] = [
  {
    src: KOUTOU_IMAGES.campus1.src,
    alt: KOUTOU_IMAGES.campus1.alt,
    label: "馬と生きる、未来をつくる。",
    catch: "馬と生きる、\n未来をつくる。",
    desc: "東関東馬事高等学院・東関東馬事専門学院。資料請求から入学、そして毎日の学院生活まで――ふたつの学院を、ひとつのプラットフォームで。",
  },
  {
    src: KOUTOU_IMAGES.riding1.src,
    alt: KOUTOU_IMAGES.riding1.alt,
    label: "ほぼ毎日、馬に乗れる学校生活。",
    catch: "ほぼ毎日、\n馬に乗れる学校生活。",
    desc: "初心者からでも大丈夫。基礎から一つひとつ、確かな騎乗技術を身につけていきます。",
  },
  {
    src: KOUTOU_IMAGES.campus3.src,
    alt: KOUTOU_IMAGES.campus3.alt,
    label: "馬とともに、365日を過ごす。",
    catch: "馬とともに、\n365日を過ごす。",
    desc: "全寮制だからこそ生まれる、馬と仲間との絆。学院生活のすべてがここにあります。",
  },
  {
    src: KOUTOU_IMAGES.horseClose.src,
    alt: KOUTOU_IMAGES.horseClose.alt,
    label: "触れて、知る。馬というパートナー。",
    catch: "触れて、知る。\n馬という、パートナー。",
    desc: "馬の目線に立ち、心を通わせる。プロフェッショナルへの第一歩は、馬との対話から。",
  },
  {
    src: KOUTOU_IMAGES.campus2.src,
    alt: KOUTOU_IMAGES.campus2.alt,
    label: "自然の中で、本物を学ぶ。",
    catch: "自然の中で、\n本物を学ぶ。",
    desc: "千葉県山武市の恵まれた環境で、座学と実践をバランスよく。ふたつの学院が、未来への扉を開きます。",
  },
];

const SCHOOLS = [
  {
    site: OFFICIAL_SITES.koutou,
    logo: KOUTOU_IMAGES.logo.src,
    /** 白抜きロゴのため濃色の下地に載せる */
    logoOnDark: true,
    photo: KOUTOU_DETAIL.tokucho1.src,
    desc: "千葉県山武市の小学校跡地をリノベーションした広大なキャンパスで、朝から晩まで馬と過ごせる高校。ほぼ毎日騎乗授業があり、乗馬ライセンスや騎乗者資格も高校授業として取得できます。",
    chips: ["一般高校乗馬コース", "騎手受験特別コース", "競走馬厩務員コース", "全寮制"],
  },
  {
    site: OFFICIAL_SITES.senmon,
    logo: SENMON_IMAGES.logo.src,
    logoOnDark: false,
    photo: SENMON_IMAGES.kankyoMain.src,
    desc: "関東と関西の4つの教育施設で約120頭の馬を学生が管理。未経験から最短1年4ヶ月でJRA競馬学校厩務員課程合格を目指せる、実践型カリキュラムの専門学院です。",
    chips: ["JRA厩務員課程", "10年連続合格実績", "報酬型の業界実習", "学生寮完備"],
  },
];

/**
 * 公式サイト → 本システム のつながり。
 * 学院の紹介は各公式サイト、資料請求から先の手続きはこのシステム、という役割分担を示す。
 */
const CONNECT_FLOW = [
  {
    step: "01",
    icon: Globe,
    title: "公式サイトで知る",
    desc: "学院の特徴・コース・募集要項・オープンキャンパスの日程は、各学院の公式サイトに最新情報があります。",
    links: OFFICIAL_SITE_LIST.map((site) => ({ href: officialUrl(site), label: site.name, external: true })),
  },
  {
    step: "02",
    icon: FileText,
    title: "このシステムで資料請求",
    desc: "どちらの学院を志望する場合も、資料請求フォームはひとつ。送信と同時にマイページアカウントが発行されます。",
    links: [{ href: "/request", label: "資料請求フォーム", external: false }],
  },
  {
    step: "03",
    icon: UserCheck,
    title: "マイページで手続き",
    desc: "動画視聴・仮審査・見学予約・出願・合否確認・入学手続きまで、その後はすべてマイページで完結します。",
    links: [{ href: "/mypage", label: "マイページ", external: false }],
  },
];

const SCHOOL_STATS = [
  { value: 118, suffix: "頭", label: "本校で管理する馬匹の数" },
  { value: 8, suffix: "施設", label: "本校の職場実習連携施設" },
  { value: 72, suffix: "名", label: "ＪＲＡ厩務員の合格者数", note: "※平成２８年度以降" },
  { value: 73, suffix: "％", label: "未経験・初心者の入学率", note: "※令和3年以降実績" },
];

const PILLARS = [
  {
    icon: Send,
    title: "入学管理 (CRM・MA)",
    desc: "資料請求から出願・合否・入学手続きまで、見込み生徒との出会いを18ステップで一元管理。対応漏れを自動フォローで防ぎます。",
  },
  {
    icon: GraduationCap,
    title: "在校生・保護者管理",
    desc: "出欠・騎乗報告・研修・外泊・食事・成績まで学院生活のすべてを記録。生徒と保護者それぞれの専用ポータルでいつでも確認できます。",
  },
  {
    icon: Sparkles,
    title: "AI分析・支援者連携",
    desc: "アンケートや適性検査をAIが分析し、生徒一人ひとりのタイプと可能性を可視化。リタッチ馬の近況はAIが要約し一口支援者へ届けます。",
  },
];

const ADMISSION_STEPS = [
  {
    step: "STEP 1",
    icon: FileText,
    title: "資料請求",
    img: KOUTOU_DETAIL.tokucho1.src,
    desc: "フォームから約1分で入力完了。氏名・学年・希望学科・馬経験などを登録すると、学院パンフレットをお届けします。担当者・発送状況もシステムで管理。",
    tags: ["入力1分", "リード管理", "LINE登録"],
    href: "/request",
    linkLabel: "資料請求フォーム",
  },
  {
    step: "STEP 2",
    icon: PlayCircle,
    title: "AI事前審査",
    img: KOUTOU_DETAIL.tokucho3.src,
    desc: "学院紹介動画の視聴状況(未視聴・途中・完了)を自動管理。入学仮審査アンケートの回答をAIが読み取り「この生徒は○○タイプ」と自動でまとめ、担当者は読むだけ。",
    tags: ["動画視聴管理", "仮審査アンケート", "AIタイプ判定"],
    href: "/mypage/video",
    linkLabel: "動画・アンケートへ",
  },
  {
    step: "STEP 3",
    icon: CalendarDays,
    title: "学校見学・オープンキャンパス",
    img: SENMON_IMAGES.taikenRiding.src,
    desc: "AI判定で参加可能となったら案内を自動送信。日程予約から参加費8,000円の決済(クレジットカード・銀行振込)までオンラインで完結します。",
    tags: ["オンライン予約", "カード決済", "銀行振込"],
    href: "/mypage/events",
    linkLabel: "見学予約へ",
  },
  {
    step: "STEP 4",
    icon: ClipboardList,
    title: "体験終了アンケート",
    img: SENMON_IMAGES.taikenCare.src,
    desc: "体験後は本人と保護者の両方が回答。「馬は好きになった」「寮生活できそう」「学費への不安」などの声をAIが分析し、入学確率を予測して表示します。",
    tags: ["本人・保護者回答", "AI分析", "入学確率予測"],
    href: "/mypage/experience",
    linkLabel: "体験アンケートへ",
  },
  {
    step: "STEP 5",
    icon: UserCheck,
    title: "出願・適性検査",
    img: KOUTOU_DETAIL.tokucho4.src,
    desc: "願書・写真・成績・作文の提出に加え、約100問の性格・適性検査を実施。リーダー性・ストレス耐性・動物適性から騎手向き・厩務員向きまでAIレポートが完成します。",
    tags: ["Web出願", "適性検査100問", "AIレポート"],
    href: "/mypage/application",
    linkLabel: "出願ページへ",
  },
  {
    step: "STEP 6",
    icon: CheckCircle2,
    title: "合否通知",
    img: KOUTOU_IMAGES.competition.src,
    desc: "メール・LINE・郵送で自動送信。合否結果とあわせて学費・入学規約・学用品一覧・制服案内・入学までの流れをまとめてお届けします。",
    tags: ["メール", "LINE", "郵送"],
    href: "/mypage/result",
    linkLabel: "合否確認へ",
  },
  {
    step: "STEP 7",
    icon: CreditCard,
    title: "入学手続き",
    img: KOUTOU_DETAIL.shisetsuDorm.src,
    desc: "専用ページで顔写真・保険証・制服やブーツのサイズ・緊急連絡先・アレルギーなどを入力。規約同意は電子署名、入学金・制服代・教材費の支払いもオンラインで完結。",
    tags: ["電子署名", "オンライン決済", "サイズ登録"],
    href: "/mypage/enrollment",
    linkLabel: "入学手続きへ",
  },
  {
    step: "STEP 8",
    icon: Users,
    title: "入学者専用ページ",
    img: KOUTOU_DETAIL.tokucho7.src,
    desc: "入学決定者だけが見られる特設ページ。入学式の案内・持ち物・寮案内・配属馬房・担当馬・クラス発表・時間割・制服の発送状況までLINE通知とあわせてお知らせします。",
    tags: ["担当馬発表", "クラス発表", "LINE通知"],
    href: "/mypage/enrollee",
    linkLabel: "入学者ページへ",
  },
];

const AI_FEATURES = [
  {
    icon: Brain,
    title: "AIタイプ判定",
    desc: "仮審査アンケートの回答から「明るく素直。動物への興味が非常に強い。初期サポート推奨」など生徒像を自動で要約し、顧客情報へ登録します。",
  },
  {
    icon: TrendingUp,
    title: "入学確率予測",
    desc: "体験後の本人・保護者アンケートをAIが分析し、入学確率を%で表示。優先的にフォローすべき生徒がひと目で分かります。",
  },
  {
    icon: ClipboardList,
    title: "性格・適性検査分析",
    desc: "約100問の検査から、コツコツ型・リーダー型などの性格に加え、騎手・厩務員・牧場・インストラクターへの適性をレポート化します。",
  },
  {
    icon: HeartHandshake,
    title: "騎乗報告のAI要約",
    desc: "毎日の騎乗報告からリタッチ馬の情報を自動抽出。今月のその馬の様子をAIが読みやすくまとめ、一口支援者と共有します。",
  },
];

const STUDENT_FEATURES = [
  { icon: CheckCircle2, title: "出欠管理", desc: "日常の出欠・遅刻・早退をワンタップで記録" },
  { icon: ClipboardList, title: "授業日報・騎乗報告", desc: "騎乗の内容と馬の状態を毎日記録" },
  { icon: Building2, title: "研修管理", desc: "牧場・乗馬クラブでの研修先と履歴を管理" },
  { icon: Moon, title: "外泊届の保護者承認", desc: "申請から保護者のオンライン承認まで完結" },
  { icon: Utensils, title: "食事管理", desc: "食べた・食べないを記録し健康を見守る" },
  { icon: GraduationCap, title: "成績・単位管理", desc: "学習成果と資格取得状況をいつでも確認" },
  { icon: Bell, title: "一斉配信 (メール・LINE)", desc: "生徒・保護者へのお知らせをまとめて送信" },
  { icon: FileText, title: "定期アンケート", desc: "在校生の声を定期的に収集し指導へ反映" },
];

const PORTALS = [
  { icon: FileText, name: "資料請求", href: "/request", desc: "はじめての方はこちら。約1分で完了", tone: "bg-brand-50 text-brand-700" },
  { icon: UserCheck, name: "入学希望者マイページ", href: "/mypage", desc: "動画視聴〜入学手続きまでの専用ページ", tone: "bg-brand-50 text-brand-700" },
  { icon: GraduationCap, name: "在校生ポータル", href: "/student", desc: "出欠・騎乗報告・研修・食事の記録", tone: "bg-emerald-50 text-emerald-700" },
  { icon: ShieldCheck, name: "保護者ポータル", href: "/parent", desc: "お子様の学院生活を見守り、外泊を承認", tone: "bg-blue-50 text-blue-700" },
  { icon: HeartHandshake, name: "一口支援者ポータル", href: "/supporter", desc: "リタッチ馬の毎月のAI要約レポート", tone: "bg-amber-50 text-amber-700" },
  { icon: Building2, name: "職員ダッシュボード", href: "/admin", desc: "全生徒の進捗と学院運営を一元管理", tone: "bg-purple-50 text-purple-700" },
];

const ADMIN_STEP_GROUPS: AdminStepGroup[] = [
  { title: "資料請求・準備", steps: ["資料請求", "資料発送", "動画視聴"] },
  { title: "仮審査・見学", steps: ["仮審査回答", "AI判定", "見学予約", "入金確認", "体験参加"] },
  { title: "出願・選考", steps: ["アンケート", "出願", "性格診断", "面接"] },
  { title: "合否・入学手続き", steps: ["合否通知", "入学手続き", "入学金確認"] },
  { title: "入学準備", steps: ["制服注文", "入寮準備", "入学式"] },
];

const FOLLOW_UPS = [
  "動画は見たが、アンケート未回答の方",
  "アンケート回答済みだが、見学予約がない方",
  "見学参加後14日経過したが、出願がない方",
];

const FUTURE_MARQUEE = KOUTOU_FUTURE.map((f) => ({ src: f.src, alt: f.alt, caption: f.alt }));

/* ============ ページ本体 ============ */

/** セクション共通の横幅 */
const WRAP = "mx-auto w-full max-w-7xl px-[6vw] xl:px-8";

export default function HomePage() {
  return (
    // overflow-x-clip: 出現アニメーション前の要素は左右に 40px ずれて待機しているため、
    // モバイルで画面の右端からはみ出して横スクロールが出ないよう切り抜く (sticky ヘッダーには影響しない)
    <div className="min-h-screen overflow-x-clip bg-white">
      <SiteHeader />

      <main>
        {/* ヒーロー */}
        <HomeHero slides={HERO_SLIDES} />

        {/* コンセプト + 3本柱 (ベントーグリッド) */}
        <section className="relative isolate overflow-hidden py-24 sm:py-32">
          <div className="bg-dots absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
          <div className="animate-blob absolute -right-40 -top-20 -z-10 h-[30rem] w-[30rem] rounded-full bg-brand-100/70 blur-3xl" />

          <div className={WRAP}>
            <div className="grid items-end gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
              <SectionHeading
                align="left"
                eyebrow="INTEGRATED PLATFORM"
                title={
                  <>
                    出会いから、卒業まで。
                    <br />
                    <span className="text-gradient-brand">すべてを、ひとつのシステムで。</span>
                  </>
                }
              />
              <Reveal delay={200}>
                <p className="text-pretty text-sm leading-loose text-gray-600 sm:text-base">
                  騎手、厩務員、乗馬インストラクター――馬のプロフェッショナルを目指す一人ひとりのために。
                  資料請求から AI 事前審査、オープンキャンパス、出願、入学手続き、そして毎日の学院生活と一口支援者への報告まで。
                  CRM・マーケティングオートメーション・入試管理・在校生管理を統合した、馬事学院独自のプラットフォームです。
                </p>
              </Reveal>
            </div>

            {/* システムができる、3つのこと */}
            <div className="mt-16 grid gap-5 md:grid-cols-3 md:grid-rows-2 lg:mt-20">
              {PILLARS.map((pillar, i) => {
                const big = i === 0;
                return (
                  <Reveal key={pillar.title} delay={i * 140} variant="zoom" className={big ? "md:row-span-2" : "md:col-span-2"}>
                    <div
                      className={`glow-card group relative flex h-full flex-col overflow-hidden rounded-3xl p-7 transition-all duration-500 hover:-translate-y-1 sm:p-8 ${
                        big
                          ? "bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 text-white shadow-2xl shadow-brand-900/25"
                          : "border border-gray-200/80 bg-white/80 shadow-sm backdrop-blur hover:shadow-xl"
                      }`}
                    >
                      {big && (
                        <>
                          <div className="bg-dots-light absolute inset-0" />
                          <div className="absolute -bottom-20 -right-16 h-64 w-64 rounded-full bg-accent-500/25 blur-3xl transition-transform duration-700 group-hover:scale-125" />
                        </>
                      )}
                      <div className="relative flex items-center justify-between">
                        <span
                          className={`flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110 ${
                            big ? "bg-white/10 text-accent-500 ring-1 ring-white/20" : "bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700"
                          }`}
                        >
                          <pillar.icon className="h-7 w-7" />
                        </span>
                        <span className={`font-serif text-5xl font-bold ${big ? "text-white/10" : "text-brand-100"}`}>
                          0{i + 1}
                        </span>
                      </div>
                      <h3 className={`relative mt-6 text-lg font-bold sm:text-xl ${big ? "text-white" : "text-gray-900"}`}>{pillar.title}</h3>
                      <p className={`relative mt-3 text-sm leading-relaxed ${big ? "text-brand-100/85" : "text-gray-600"}`}>{pillar.desc}</p>
                      {big && (
                        <Link
                          href="/request"
                          className="relative mt-auto inline-flex w-fit items-center gap-2 pt-8 text-sm font-bold text-accent-500 transition-all hover:gap-3"
                        >
                          まずは資料請求から <ArrowRight className="h-4 w-4" />
                        </Link>
                      )}
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 数字で見る学院 */}
        <section className="px-[4vw] xl:px-8">
          <Reveal variant="zoom">
            <div className="relative isolate mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-800 via-brand-900 to-[#16261a] px-6 py-14 shadow-2xl shadow-brand-900/30 sm:px-12 sm:py-16">
              <div className="bg-dots-light absolute inset-0 -z-10" />
              <div className="animate-blob absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-brand-500/30 blur-3xl" />
              <div className="animate-blob absolute -bottom-24 -right-16 -z-10 h-72 w-72 rounded-full bg-accent-500/20 blur-3xl [animation-delay:-9s]" />
              <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4 lg:divide-x lg:divide-white/10">
                {SCHOOL_STATS.map((stat, i) => (
                  <Reveal key={stat.label} delay={i * 120} className="text-center lg:px-4">
                    <p className="font-serif text-4xl font-bold tabular-nums sm:text-6xl">
                      <span className="text-gradient-light">
                        <Counter value={stat.value} />
                      </span>
                      <span className="ml-1 text-lg text-accent-500 sm:text-2xl">{stat.suffix}</span>
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-brand-100/85 sm:text-sm">{stat.label}</p>
                    {"note" in stat && stat.note && (
                      <p className="mt-1 text-[10px] leading-relaxed text-brand-200/55 sm:text-xs">{stat.note}</p>
                    )}
                  </Reveal>
                ))}
              </div>
            </div>
          </Reveal>
        </section>

        {/* ふたつの学院 (公式サイトへの導線つき) */}
        <section className="py-24 sm:py-32">
          <div className={WRAP}>
            <SectionHeading
              eyebrow="OUR SCHOOLS"
              title="ふたつの学院"
              lead="高校から入学する「高等課程」と、高校卒業後・社会人から目指す「専門課程」。学院そのものの情報はそれぞれの公式サイトに、資料請求から先の手続きと学院生活はこのシステムにまとまっています。"
            />
            <div className="mt-14 grid gap-8 lg:grid-cols-2">
              {SCHOOLS.map((school, i) => (
                <Reveal key={school.site.key} variant={i === 0 ? "right" : "left"} delay={i * 150}>
                  <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-gray-200/80 bg-white shadow-sm transition-all duration-500 hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-brand-900/10">
                    <div className="img-zoom relative h-60 sm:h-72">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={school.photo} alt={school.site.name} className="h-full w-full object-cover" loading="lazy" />
                      <div className="absolute inset-0 bg-gradient-to-t from-brand-900/85 via-brand-900/20 to-transparent" />
                      <span className="absolute left-5 top-5 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[10px] font-bold tracking-[0.2em] text-white backdrop-blur-md">
                        {school.site.division}
                      </span>
                      <div className="absolute bottom-5 left-6 right-6">
                        <p className="text-[10px] font-bold tracking-[0.25em] text-accent-500">{school.site.en}</p>
                        <h3 className="mt-1 text-2xl font-bold text-white drop-shadow sm:text-3xl">{school.site.name}</h3>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-6 sm:p-8">
                      {/* 横長のロゴでも狭い画面でドメイン表記が見切れないよう、入りきらなければ折り返す */}
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-gray-100 pb-5">
                        <span className={`inline-flex max-w-full items-center rounded-xl ${school.logoOnDark ? "bg-brand-800 px-3 py-2 shadow-inner" : ""}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={school.logo} alt={`${school.site.name} ロゴ`} className="h-9 w-auto max-w-full object-contain" loading="lazy" />
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1 text-[11px] font-semibold text-gray-500">
                          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                          {school.site.domain}
                        </span>
                      </div>

                      <p className="mt-6 font-serif text-lg font-bold text-brand-700">{school.site.tagline}</p>
                      <p className="mt-3 text-pretty text-sm leading-relaxed text-gray-600">{school.desc}</p>
                      <div className="mt-5 flex flex-wrap gap-2">
                        {school.chips.map((chip) => (
                          <span
                            key={chip}
                            className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-50 to-brand-100 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200/60"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            {chip}
                          </span>
                        ))}
                      </div>

                      <div className="mt-6 rounded-2xl bg-gray-50/80 p-4">
                        <p className="text-[11px] font-bold tracking-[0.2em] text-gray-400">公式サイトの主要ページ</p>
                        <div className="mt-3">
                          <OfficialLinkChips site={school.site} />
                        </div>
                      </div>

                      <div className="mt-auto flex flex-col gap-3 pt-7 sm:flex-row">
                        <a
                          href={officialUrl(school.site)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group/btn inline-flex min-h-[50px] flex-1 items-center justify-center gap-1.5 rounded-full bg-brand-700 px-5 text-sm font-bold text-white shadow-lg shadow-brand-900/15 transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-xl active:translate-y-0"
                        >
                          公式サイトを見る
                          <ExternalLink className="h-4 w-4 transition-transform duration-300 group-hover/btn:rotate-12" aria-hidden="true" />
                        </a>
                        <a
                          href={openCampusUrl(school.site)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group/btn inline-flex min-h-[50px] flex-1 items-center justify-center gap-1.5 rounded-full border border-brand-300 px-5 text-sm font-bold text-brand-700 transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-600 hover:bg-brand-50 active:translate-y-0"
                        >
                          オープンキャンパス
                          <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover/btn:-translate-y-0.5 group-hover/btn:translate-x-0.5" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>

            {/* 公式サイトとシステムの役割分担 */}
            <Reveal delay={150}>
              <div className="relative mt-10 overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-6 sm:mt-12 sm:p-10">
                <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-12">
                  <div className="lg:w-[28%]">
                    <p className="text-[11px] font-bold tracking-[0.3em] text-accent-600">CONNECTED</p>
                    <h3 className="mt-2 text-xl font-bold text-gray-900">ふたつの公式サイトと、ひとつのシステム</h3>
                    <p className="mt-3 text-pretty text-xs leading-relaxed text-gray-500 sm:text-sm">
                      学院を知るのは公式サイト、そこから先の手続きと学院生活はこのシステム。
                      どちらの学院を志望する方も、同じ入り口でお迎えします。
                    </p>
                  </div>
                  <ol className="relative grid flex-1 gap-4 sm:grid-cols-3">
                    {/* ステップをつなぐ線 */}
                    <span className="absolute left-[16%] right-[16%] top-9 hidden h-px bg-gradient-to-r from-brand-200 via-accent-500/60 to-brand-200 sm:block" aria-hidden="true" />
                    {CONNECT_FLOW.map((item) => (
                      <li
                        key={item.step}
                        className="relative flex h-full flex-col rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-900/20">
                            <item.icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="font-serif text-xl font-bold text-brand-200">{item.step}</span>
                        </div>
                        <h4 className="mt-4 text-sm font-bold text-gray-900">{item.title}</h4>
                        <p className="mt-2 flex-1 text-xs leading-relaxed text-gray-500">{item.desc}</p>
                        <div className="mt-4 flex flex-col gap-1.5 border-t border-gray-100 pt-3">
                          {item.links.map((link) =>
                            link.external ? (
                              <a
                                key={link.href}
                                href={link.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 transition-colors duration-200 hover:text-brand-800"
                              >
                                {link.label} <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              </a>
                            ) : (
                              <Link
                                key={link.href}
                                href={link.href}
                                className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 transition-all duration-200 hover:gap-2 hover:text-brand-800"
                              >
                                {link.label} <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              </Link>
                            )
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 入学までの流れ (8ステップ) */}
        <section className="relative isolate overflow-hidden bg-gradient-to-b from-brand-50/80 via-brand-50/40 to-white py-24 sm:py-32">
          <div className="bg-dots absolute inset-0 -z-10 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          <div className={WRAP}>
            <SectionHeading
              eyebrow="ADMISSION FLOW"
              title="資料請求から入学までの8ステップ"
              lead="すべてのステップがオンラインでつながっているから、迷わない。あなたの「今」に合わせて、システムが次の一歩をご案内します。"
            />

            <ol className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {ADMISSION_STEPS.map((item, i) => (
                <Reveal key={item.step} as="li" delay={(i % 4) * 110} variant="up">
                  <div className="group flex h-full flex-col overflow-hidden rounded-3xl border border-gray-200/80 bg-white shadow-sm transition-all duration-500 hover:-translate-y-1.5 hover:border-brand-200 hover:shadow-2xl hover:shadow-brand-900/10">
                    <div className="img-zoom relative h-40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.img} alt={item.title} className="h-full w-full object-cover" loading="lazy" />
                      <div className="absolute inset-0 bg-gradient-to-t from-brand-900/70 via-brand-900/10 to-transparent" />
                      <span className="absolute left-4 top-4 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold tracking-widest text-brand-700 shadow-sm backdrop-blur">
                        {item.step}
                      </span>
                      <span className="absolute bottom-3 right-4 font-serif text-5xl font-bold leading-none text-white/25 transition-colors duration-500 group-hover:text-white/50">
                        0{i + 1}
                      </span>
                    </div>
                    <div className="relative flex flex-1 flex-col p-5 pt-8">
                      <span className="absolute -top-6 left-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-900/25 ring-4 ring-white transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110">
                        <item.icon className="h-5 w-5" />
                      </span>
                      <h3 className="text-base font-bold text-gray-900">{item.title}</h3>
                      <p className="mt-2.5 flex-1 text-xs leading-relaxed text-gray-600">{item.desc}</p>
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {item.tags.map((tag) => (
                          <span key={tag} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-semibold text-brand-700 ring-1 ring-brand-100">
                            {tag}
                          </span>
                        ))}
                      </div>
                      <Link
                        href={item.href}
                        className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-brand-600 transition-all hover:gap-3 hover:text-brand-800"
                      >
                        {item.linkLabel} <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* AI機能 (ダークセクション) */}
        <section className="relative isolate overflow-hidden bg-[#0f1d13] py-24 sm:py-32">
          <div className="bg-dots-light absolute inset-0 -z-10" />
          <div className="animate-blob absolute left-1/4 top-0 -z-10 h-[26rem] w-[26rem] rounded-full bg-brand-500/25 blur-3xl" />
          <div className="animate-blob absolute bottom-0 right-1/4 -z-10 h-[22rem] w-[22rem] rounded-full bg-accent-500/15 blur-3xl [animation-delay:-6s]" />
          <div className={WRAP}>
            <SectionHeading
              tone="dark"
              eyebrow="AI POWERED"
              title={
                <>
                  AIが、<span className="text-gradient-light">担当者の目と手</span>になる。
                </>
              }
              lead="アンケートも適性検査も騎乗報告も、読み込んでまとめるのはAIの仕事。職員は「読むだけ」で、一人ひとりに向き合う時間が増えます。"
            />
            <div className="mt-14 grid gap-5 sm:grid-cols-2">
              {AI_FEATURES.map((feature, i) => (
                <Reveal key={feature.title} delay={i * 130}>
                  <div className="glow-card group h-full rounded-3xl border border-white/10 bg-white/[0.04] p-7 backdrop-blur-sm transition-all duration-500 hover:-translate-y-1 hover:bg-white/[0.07] sm:p-8">
                    <div className="flex items-center gap-4">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400/30 to-accent-500/20 text-accent-500 ring-1 ring-white/15 transition-transform duration-500 group-hover:scale-110">
                        <feature.icon className="h-6 w-6" />
                      </span>
                      <h3 className="text-lg font-bold text-white">{feature.title}</h3>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-brand-100/75">{feature.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 在校生・保護者管理 */}
        <section className="py-24 sm:py-32">
          <div className={`${WRAP} grid items-center gap-14 lg:grid-cols-2`}>
            <div>
              <SectionHeading
                align="left"
                eyebrow="SCHOOL LIFE"
                title={
                  <>
                    入学してからも、
                    <br />
                    <span className="text-gradient-brand">毎日をまるごとサポート。</span>
                  </>
                }
                lead="全寮制だからこそ、日々の記録と保護者との連携が大切。出欠から騎乗報告、外泊届の承認、食事の記録まで、学院生活のすべてをメールよりも身近な LINE 連動でつなぎます。"
              />
              <div className="mt-9 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                {STUDENT_FEATURES.map((feature, i) => (
                  <Reveal key={feature.title} delay={i * 70} variant="up">
                    <div className="group flex h-full items-start gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lg">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700 transition-colors duration-300 group-hover:from-brand-500 group-hover:to-brand-700 group-hover:text-white">
                        <feature.icon className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-gray-900">{feature.title}</h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-gray-500">{feature.desc}</p>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
              <Reveal delay={200}>
                <div className="mt-9 flex flex-wrap gap-3">
                  <Link
                    href="/student"
                    className="group inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand-900/15 transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-xl"
                  >
                    在校生ポータルへ <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                  <Link
                    href="/parent"
                    className="group inline-flex items-center gap-1.5 rounded-full border border-brand-300 bg-white px-6 py-3 text-sm font-bold text-brand-700 transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-600 hover:bg-brand-50"
                  >
                    保護者ポータルへ <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                </div>
              </Reveal>
            </div>

            {/* 写真コラージュ */}
            <div className="relative">
              <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-brand-100 via-brand-50 to-accent-500/10 blur-2xl" />
              <div className="grid grid-cols-2 gap-4">
                {[
                  { img: SENMON_IMAGES.dormRoom, offset: false },
                  { img: SENMON_IMAGES.dormMeal, offset: true },
                  { img: KOUTOU_DETAIL.shisetsuShokudo, offset: false },
                  { img: KOUTOU_DETAIL.tokucho2, offset: true },
                ].map(({ img, offset }, i) => (
                  <Reveal key={img.src} variant="zoom" delay={100 + i * 140}>
                    <div className={`img-zoom overflow-hidden rounded-3xl shadow-xl ring-1 ring-black/5 ${offset ? "mt-10" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.src} alt={img.alt} className="h-48 w-full object-cover sm:h-60" loading="lazy" />
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* リタッチ馬 × 一口支援者 */}
        <section className="bg-gradient-to-b from-white via-accent-500/[0.04] to-white pb-24 sm:pb-32">
          <div className={`${WRAP} grid items-center gap-14 lg:grid-cols-2`}>
            <Reveal variant="right">
              <div className="relative">
                <div className="img-zoom relative overflow-hidden rounded-[2rem] shadow-2xl shadow-brand-900/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={KOUTOU_IMAGES.horseClose.src} alt="リタッチ馬" className="h-80 w-full object-cover sm:h-[28rem]" loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  <p className="absolute bottom-6 left-7 right-7 font-serif text-xl font-bold text-white drop-shadow sm:text-2xl">
                    引退競走馬に、第二の馬生を。
                  </p>
                </div>
                {/* 浮遊するAI要約カード */}
                <div className="animate-float-slow absolute -right-2 -top-6 w-56 rounded-2xl border border-white/60 bg-white/85 p-4 shadow-2xl backdrop-blur-md sm:-right-6 sm:w-64">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent-500 to-accent-600 text-white">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[10px] font-bold tracking-widest text-accent-600">AI SUMMARY</p>
                      <p className="text-xs font-bold text-gray-900">今月のレポート</p>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5" aria-hidden="true">
                    <span className="block h-1.5 w-full rounded-full bg-gray-200" />
                    <span className="block h-1.5 w-4/5 rounded-full bg-gray-200" />
                    <span className="block h-1.5 w-3/5 rounded-full bg-brand-200" />
                  </div>
                </div>
              </div>
            </Reveal>
            <div>
              <SectionHeading
                align="left"
                variant="left"
                eyebrow="RETOUCH HORSES"
                title={
                  <>
                    リタッチ馬の「今月」を、
                    <br />
                    一口支援者のもとへ。
                  </>
                }
                lead="学院では引退競走馬(リタッチ馬)を受け入れ、生徒たちが日々ケアと調教を行っています。毎日の騎乗報告からリタッチ馬の情報をシステムが自動でピックアップ。AIがひと月の様子を読みやすく要約し、その馬を支える一口支援者の皆さまへ毎月お届けします。"
              />
              <Reveal variant="left" delay={150}>
                <ul className="mt-7 space-y-3 text-sm text-gray-700">
                  {["騎乗報告からリタッチ馬の記録を自動抽出", "AIが今月の調子・成長・エピソードを要約", "支援者専用ポータルでいつでも閲覧可能"].map((point) => (
                    <li key={point} className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white px-4 py-3 shadow-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/supporter"
                  className="group mt-8 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-accent-500 to-accent-600 px-7 text-sm font-bold text-white shadow-lg shadow-accent-600/25 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl"
                >
                  一口支援者ポータルへ <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 職員ダッシュボード (アプリ画面風モック) */}
        <section className="relative isolate overflow-hidden bg-gradient-to-b from-brand-50/70 to-white py-24 sm:py-32">
          <div className="bg-dots absolute inset-0 -z-10 opacity-50 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
          <div className="mx-auto w-full max-w-6xl px-[6vw] xl:px-8">
            <SectionHeading
              eyebrow="STAFF DASHBOARD"
              title="対応漏れを、ゼロへ。"
              lead="生徒ごとの進捗を5つの主要ステップでひと目に把握できる職員用ダッシュボード。フォローが必要な生徒はシステムが自動で抽出し、メール・LINEでアプローチできます。"
            />

            <Reveal delay={150} variant="zoom">
              <div className="mt-14 overflow-hidden rounded-3xl border border-gray-200/80 bg-white shadow-2xl shadow-brand-900/10">
                {/* ウィンドウのタイトルバー */}
                <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50/80 px-5 py-3">
                  <span className="h-3 w-3 rounded-full bg-red-300" />
                  <span className="h-3 w-3 rounded-full bg-amber-300" />
                  <span className="h-3 w-3 rounded-full bg-emerald-300" />
                  <span className="ml-3 hidden rounded-md bg-white px-3 py-0.5 text-[11px] text-gray-400 ring-1 ring-gray-200 sm:inline">
                    bajigaku.link/admin
                  </span>
                </div>
                <div className="p-5 sm:p-8">
                  <h3 className="text-sm font-bold text-gray-700">入学までの進捗管理 (5ステップ・全18項目)</h3>
                  <div className="mt-4">
                    <AdminStepsAccordion groups={ADMIN_STEP_GROUPS} />
                  </div>
                  <div className="mt-8 grid gap-4 sm:grid-cols-3">
                    {FOLLOW_UPS.map((follow, i) => (
                      <Reveal key={follow} delay={i * 120}>
                        <div className="flex h-full items-start gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
                          <span className="relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                            <Bell className="h-3.5 w-3.5" />
                            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-ping rounded-full bg-amber-500" />
                          </span>
                          <div>
                            <p className="text-xs font-bold text-amber-800">自動抽出</p>
                            <p className="mt-1 text-xs leading-relaxed text-amber-700">{follow}</p>
                          </div>
                        </div>
                      </Reveal>
                    ))}
                  </div>
                  <p className="mt-6 text-center text-xs text-gray-400">
                    抽出された対象者には、メール・LINEでワンクリックフォロー。入学率の向上に直結します。
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 6つのポータル */}
        <section className="py-24 sm:py-32">
          <div className={WRAP}>
            <SectionHeading
              eyebrow="PORTALS"
              title="あなた専用の入り口"
              lead="入学希望者・在校生・保護者・一口支援者・職員。それぞれの立場に合わせた6つのポータルを用意しています。"
            />
            <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {PORTALS.map((portal, i) => (
                <Reveal key={portal.name} delay={i * 90} variant="zoom">
                  <Link
                    href={portal.href}
                    className="glow-card group relative flex h-full flex-col overflow-hidden rounded-3xl border border-gray-200/80 bg-white p-7 shadow-sm transition-all duration-500 hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-brand-900/10"
                  >
                    <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-50 transition-transform duration-700 group-hover:scale-[2.2]" />
                    <div className="relative flex items-start justify-between">
                      <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${portal.tone} ring-1 ring-black/5 transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110`}>
                        <portal.icon className="h-5 w-5" />
                      </span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-400 transition-all duration-300 group-hover:border-brand-600 group-hover:bg-brand-600 group-hover:text-white">
                        <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:rotate-45" />
                      </span>
                    </div>
                    <h3 className="relative mt-6 text-lg font-bold text-gray-900">{portal.name}</h3>
                    <p className="relative mt-2 flex-1 text-xs leading-relaxed text-gray-500 sm:text-sm">{portal.desc}</p>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 目指せる進路 (マーキー) */}
        <section className="bg-gradient-to-b from-white via-brand-50/60 to-white pb-24 sm:pb-32">
          <SectionHeading
            className="px-[6vw]"
            eyebrow="FUTURE"
            title="生徒たちの未来 — 目指せる進路"
            lead="JRA騎手・NAR騎手・厩務員から、生産・育成牧場、乗馬クラブ、観光牧場、養老牧場まで。性格・適性検査のAI分析が、一人ひとりに合った馬の仕事への道を照らします。"
          />
          <Reveal delay={200} className="mt-12">
            <PhotoMarquee items={FUTURE_MARQUEE} fadeFrom="from-brand-50/60" />
          </Reveal>
        </section>

        {/* CTA */}
        <section className="px-[4vw] pb-24 xl:px-8">
          <Reveal variant="zoom">
            <div className="relative isolate mx-auto max-w-7xl overflow-hidden rounded-[2rem] px-6 py-20 text-center shadow-2xl shadow-brand-900/30 sm:px-12 sm:py-28">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={KOUTOU_IMAGES.cover.src} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full object-cover" loading="lazy" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-900/95 via-brand-800/85 to-brand-900/70" />
              <div className="animate-blob absolute -left-20 -top-20 -z-10 h-72 w-72 rounded-full bg-accent-500/25 blur-3xl" />
              <div className="animate-blob absolute -bottom-24 -right-10 -z-10 h-80 w-80 rounded-full bg-brand-400/25 blur-3xl [animation-delay:-8s]" />

              <p className="font-serif text-base text-accent-500 sm:text-lg">馬と生きる未来への、最初の一歩。</p>
              <h2 className="mt-4 text-3xl font-bold text-white sm:text-5xl">
                まずは、<span className="text-gradient-light">資料請求から。</span>
              </h2>
              <p className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-brand-100/90 sm:text-base">
                約1分の入力で、パンフレット・学院紹介動画・オープンキャンパスのご案内をお届けします。
              </p>
              <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/request"
                  className="group shine relative inline-flex min-h-[58px] min-w-[240px] items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-accent-500 to-accent-600 px-10 text-base font-bold text-white shadow-xl shadow-accent-600/30 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  無料で資料請求する
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                <a
                  href="tel:05068753336"
                  className="inline-flex min-h-[58px] min-w-[240px] items-center justify-center gap-2 rounded-full border border-white/40 bg-white/10 px-8 text-sm font-semibold text-white backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" /> 050-6875-3336
                </a>
              </div>

              {/* 学院そのものを詳しく知りたい方は公式サイトへ */}
              <div className="mx-auto mt-12 flex max-w-3xl flex-col items-center gap-3 border-t border-white/15 pt-8 sm:flex-row sm:justify-center sm:gap-8">
                <span className="text-[11px] font-bold tracking-[0.3em] text-brand-100/60">OFFICIAL SITES</span>
                {OFFICIAL_SITE_LIST.map((site) => (
                  <a
                    key={site.key}
                    href={officialUrl(site)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-white transition-colors duration-300 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {site.name}
                    <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      {/* フッター */}
      <footer className="relative isolate overflow-hidden bg-[#0f1d13] pb-10 pt-16 text-brand-100/70">
        <div className="bg-dots-light absolute inset-0 -z-10" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent-500/50 to-transparent" />
        <div className={`${WRAP} grid gap-10 sm:grid-cols-2 lg:grid-cols-4`}>
          <div className="sm:col-span-2">
            <p className="font-serif text-xl font-bold text-white">東関東馬事学院 統合プラットフォーム</p>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-brand-100/60">
              東関東馬事高等学院・東関東馬事専門学院の入学管理から在校生管理、一口支援者への報告までを一元化する統合管理システムです。
            </p>
            <dl className="mt-6 space-y-2.5 text-xs">
              <div className="flex items-start gap-2">
                <dt className="sr-only">電話</dt>
                <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-500" aria-hidden="true" />
                <dd>
                  <a href="tel:05068753336" className="font-semibold text-white transition-colors duration-200 hover:text-accent-500">
                    050-6875-3336
                  </a>
                  <span className="ml-2 text-brand-100/50">10:00 - 17:00</span>
                </dd>
              </div>
              <div className="flex items-start gap-2">
                <dt className="sr-only">所在地</dt>
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-500" aria-hidden="true" />
                <dd className="text-brand-100/60">{OFFICIAL_SITES.koutou.address}</dd>
              </div>
            </dl>
          </div>

          <div>
            <p className="text-xs font-bold tracking-widest text-accent-500">入学をお考えの方</p>
            <ul className="mt-4 space-y-2.5 text-xs">
              {[
                { href: "/request", label: "資料請求" },
                { href: "/mypage", label: "マイページ" },
                { href: "/mypage/events", label: "学校見学・オープンキャンパス" },
                { href: "/login", label: "ログイン" },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold tracking-widest text-accent-500">在校生・関係者の方</p>
            <ul className="mt-4 space-y-2.5 text-xs">
              {[
                { href: "/student", label: "在校生ポータル" },
                { href: "/parent", label: "保護者ポータル" },
                { href: "/supporter", label: "一口支援者ポータル" },
                { href: "/admin", label: "職員ダッシュボード" },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={`${WRAP} mt-12`}>
          <div className="border-t border-white/10 pt-6 text-center text-[11px] text-brand-100/40">
            © 東関東馬事高等学院・東関東馬事専門学院 入学・在校生統合管理システム
          </div>
        </div>
      </footer>
    </div>
  );
}
