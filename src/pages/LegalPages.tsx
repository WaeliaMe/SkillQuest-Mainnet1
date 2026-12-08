import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FileText,
  Mail,
  ShieldCheck,
} from '@/src/components/ui/lucideIcons';
import { useAuth } from '../context/AuthContext';
import { useSkillQuest } from '../context/SkillQuestContext';
import { getUiCopy } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { usePiUser } from '../pi/PiAuth';
import type { LearningLanguage } from '../types/skillquest';

interface LegalSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const EFFECTIVE_DATE = 'December 8, 2026';
const CONTACT_EMAIL = 'support@skill-quest.app';
const OFFICIAL_PI_HANDLE = '@waeliame';

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  return false;
}

function getPrivacyContent(lang: LearningLanguage): {
  title: string;
  subtitle: string;
  sections: LegalSection[];
} {
  if (lang === 'ar') {
    return {
      title: 'سياسة الخصوصية — SkillQuest',
      subtitle:
        'توضح هذه السياسة كيف تجمع منصة SkillQuest بياناتك التعليمية وبيانات تسجيل الدخول عبر شبكة Pi وGoogle وتستخدمها وتحميها.',
      sections: [
        {
          title: '01. نظرة عامة والجهة المسؤولة',
          paragraphs: [
            'تلتزم منصة SkillQuest ("المنصة" أو "نحن") بحماية خصوصية المتعلمين ورواد شبكة Pi Network. تنطبق سياسة الخصوصية هذه عند استخدامك لتطبيق الويب أو فتحه داخل متصفح Pi Browser أو عبر نطاقنا الرسمي (https://skill-quest-mainnet1.vercel.app).',
            `لأي استفسارات متعلقة بالخصوصية أو طلبات البيانات، يمكنك التواصل معنا عبر البريد الرسمي (${CONTACT_EMAIL}) أو عبر الحساب الرسمي على شبكة Pi (${OFFICIAL_PI_HANDLE}) أو من قسم الدعم داخل التطبيق في صفحتي الملف الشخصي والمحفظة.`,
          ],
        },
        {
          title: '02. البيانات التي نجمعها',
          paragraphs: [
            'نجمع فقط البيانات اللازمة لتشغيل حسابك التعليمي ومزامنة تقدمك والتحقق من المدفوعات والمكافآت:',
          ],
          bullets: [
            'بيانات الهوية والمصادقة: اسم المستخدم في شبكة Pi ومعرّف Pi الفريد (UID) عند تسجيل الدخول عبر Pi، أو الاسم الظاهر والبريد الإلكتروني ومعرّف الحساب عند استخدام Google أو البريد الإلكتروني عبر Firebase Auth.',
            'بيانات التعلّم والملف الشخصي: المهارات المختارة، الدروس المكتملة، نتائج الاختبارات، نقاط الخبرة (XP)، سلسلة الحضور اليومي المرتبطة بالتقويم الفعلي، تفضيل اللغة، والمشاريع أو الملاحظات التي ترفعها طوعاً إلى معرض الأعمال.',
            'تفاعلات المعلّم الذكي والصوت الحي: الأسئلة والتمارين التي ترسلها إلى الاستوديو التعليمي الذكي أو جلسات الصوت الحي لتوليد الشروحات التفاعلية أو تقييم إجاباتك.',
            'سجلات معاملات Pi والإعلانات: معرّفات الدفع على شبكة Pi (paymentId و txid) ومعرّفات إعلانات المكافآت (adId) للتحقق من صحتها عبر خادم المنصة ومنصة Pi الرسمية.',
          ],
        },
        {
          title: '03. أمان محفظة Pi وعبارة المرور',
          paragraphs: [
            'محفظة Pi الخاصة بك هي محفظة غير وصائية (Non-Custodial). لا تطلب منصة SkillQuest أبداً عبارة المرور المكوّنة من 24 كلمة أو مفاتيحك الخاصة، ولا تجمعها أو تخزّنها تحت أي ظرف.',
            'تتم جميع عمليات توقيع المعاملات والموافقة عليها بالبصمة أو التعرف على الوجه أو عبارة المرور مباشرة داخل واجهة محفظة Pi الآمنة في متصفح Pi Browser.',
          ],
        },
        {
          title: '04. كيفية استخدام البيانات',
          paragraphs: ['نستخدم البيانات التي نجمعها للأغراض التالية حصراً:'],
          bullets: [
            'توثيق الجلسة وحفظ تقدمك التعليمي وسلاسل الحضور والاشتراكات وجلسات التعدين المستدام كل 24 ساعة عبر الأجهزة.',
            'التحقق الخادمي من مدفوعات Pi الحقيقية (الإيداع، باقات الاشتراك الشهرية، السحب، درع السلسلة، وبطاقة الرائد) ومنع تكرار استخدام مكافآت الإعلانات.',
            'تقديم شروحات صوتية ومرئية ومحادثات صوتية حية مخصصة لمستواك عبر خدمات الذكاء الاصطناعي.',
            'منع الاحتيال وإساءة الاستخدام والحفاظ على أمان المنصة واستقرارها.',
          ],
        },
        {
          title: '05. التخزين السحابي والخدمات الخارجية',
          paragraphs: [
            'تُحفظ بيانات الحساب والمزامنة في سحابة آمنة (Google Firebase Firestore وواجهة مزامنة جلسات Pi الموثّقة) مع قواعد وصول صارمة تقصر قراءة وتعديل بياناتك على حسابك الموثّق فقط، كما يُخزّن جزء من الحالة محلياً لكل حساب في متصفحك (localStorage) لضمان عدم تداخل الحسابات وسرعة الاستجابة.',
            'نعتمد على واجهات برمجة التطبيقات الرسمية لشبكة Pi Network (مصادقة المستخدم، المدفوعات، والتحقق من شبكة إعلانات المطورين) وعلى خدمات Gemini API لمعالجة الشروحات التعليمية والتقييم والصوت الحي، دون بيع بياناتك لأي طرف ثالث أو وسطاء إعلانات خارجيين.',
          ],
        },
        {
          title: '06. ملفات الارتباط وأمان الجلسات',
          paragraphs: [
            'تستخدم المنصة رمز جلسة موثّقاً آمناً (HttpOnly Cookie إضافةً إلى رأس مصادقة الجلسة المشفّر في متصفحات Pi WebView) لحفظ جلسة التحقق مع شبكة Pi ومنع التلاعب بالطلبات.',
          ],
        },
        {
          title: '07. الاحتفاظ بالبيانات وحقوقك',
          paragraphs: [
            'نحتفظ ببياناتك وسجل تقدمك الحقيقي بشكل دائم طالما بقي حسابك نشطاً لضمان تزامن الإنجازات والمحفظة عبر الأجهزة. يمكنك في أي وقت تسجيل الخروج من جلسة Pi أو Google أو مراسلتنا لطلب تصدير بياناتك أو حذف حسابك بالكامل.',
            `لتقديم طلب تصدير أو حذف نهائي للبيانات، تواصل معنا عبر البريد الرسمي (${CONTACT_EMAIL}) أو الحساب الرسمي (${OFFICIAL_PI_HANDLE}) أو تذكرة الدعم داخل التطبيق.`,
          ],
        },
        {
          title: '08. خصوصية القاصرين وتحديثات السياسة',
          paragraphs: [
            'المنصة غير موجّهة للأطفال دون سن 13 عاماً (أو السن القانوني المطلوب في بلدك). قد نقوم بتحديث سياسة الخصوصية هذه عند إضافة مزايا جديدة، وسيتم نشر أي تعديل مع تحديث تاريخ السريان في أعلى هذه الصفحة.',
          ],
        },
      ],
    };
  }

  return {
    title: 'Privacy Policy — SkillQuest',
    subtitle:
      'This Privacy Policy explains how SkillQuest collects, processes, stores, and protects your information when you learn, sign in with Pi Network or Google, or complete Pi transactions.',
    sections: [
      {
        title: '01. Overview & Data Controller',
        paragraphs: [
          'SkillQuest ("we", "our", or "the Platform") respects your privacy and handles personal and educational data with strict minimization and security on our official domain (https://skill-quest-mainnet1.vercel.app).',
          `If you have privacy questions or data requests, contact our team via official support email (${CONTACT_EMAIL}), our official Pi handle (${OFFICIAL_PI_HANDLE}), or our in-app support card in Profile & Wallet.`,
        ],
      },
      {
        title: '02. Information We Collect',
        paragraphs: [
          'We collect only the information required to run your learning workspace, verify Pi Network interactions, and synchronize your progress:',
        ],
        bullets: [
          'Identity & Authentication Data: Your Pi Network username and unique Pi UID when connecting via Pi SDK or Pi Sign-In, or your display name, verified email address, and account ID when signing in via Google or Firebase Authentication.',
          'Learning & Portfolio Data: Selected curricula, completed lessons, quiz scores, XP, calendar-synced daily check-in streaks, language preference, and project deliverables or reflections you voluntarily submit to your portfolio.',
          'AI Mentor & Live Voice Sessions: Questions, study notes, audio inputs for Live Voice tutoring, and practical exercise answers submitted to the AI Learning Studio for educational feedback.',
          'Pi Payment & Ad Verification Records: Pi Network payment identifiers (paymentId, txid) and rewarded ad session identifiers (adId) required solely for server-side verification with the Pi Platform API.',
        ],
      },
      {
        title: '03. Non-Custodial Pi Wallet Protection',
        paragraphs: [
          'SkillQuest never asks for, collects, transmits, or stores your 24-word Pi Wallet passphrase or private keys.',
          'All Pi transaction signing—including fingerprint, Face ID, or passphrase confirmation—takes place exclusively inside Pi Browser’s native Pi Wallet interface.',
        ],
      },
      {
        title: '04. How We Use Information',
        paragraphs: ['We use collected data strictly for the following purposes:'],
        bullets: [
          'Authenticating your session and syncing your learning progress, 24-hour SQT mining cycles, streaks, and monthly subscription tier across devices.',
          'Validating real Pi Mainnet/Testnet payments, withdrawals, and Pi Developer Ad Network rewards against official Pi Platform endpoints to prevent fraud or replay abuse.',
          'Generating tailored interactive lessons, voice explanations, Live Voice AI tutoring, and exercise evaluations.',
          'Maintaining platform security, rate limits, and diagnostic reliability.',
        ],
      },
      {
        title: '05. Data Storage & Third-Party Processors',
        paragraphs: [
          'Cloud account records and learning history are stored securely per authenticated user across Google Firebase Firestore and verified Pi session cloud sync, while per-account browser localStorage ensures instant responsiveness without mixing user accounts.',
          'We integrate directly with Pi Network APIs (Authentication, Payments, and Developer Ad Network) and Google Gemini AI APIs for educational generation and real-time voice tutoring. SkillQuest does not sell personal data or share it with external data brokers.',
        ],
      },
      {
        title: '06. Cookies & Session Security',
        paragraphs: [
          'SkillQuest uses signed HTTP-only session cookies and encrypted Pi session headers so verified Pi sign-in sessions remain stable inside both Pi Browser WebViews and standard web browsers.',
        ],
      },
      {
        title: '07. Data Retention & Your Rights',
        paragraphs: [
          'We retain your real learning progress, wallet ledger, and achievements while your account remains active. You may sign out of Pi or Google sessions at any time or request export or complete deletion of your cloud records.',
          `To request data export or account deletion, reach out via ${CONTACT_EMAIL}, ${OFFICIAL_PI_HANDLE}, or our in-app support channels with your registered email address or Pi @username.`,
        ],
      },
      {
        title: '08. Children’s Privacy & Policy Changes',
        paragraphs: [
          'SkillQuest is not directed to children under 13 (or the applicable age of digital consent in your jurisdiction). We may update this Privacy Policy as features evolve; material updates will reflect the revised effective date above.',
        ],
      },
    ],
  };
}

function getTermsContent(lang: LearningLanguage): {
  title: string;
  subtitle: string;
  sections: LegalSection[];
} {
  if (lang === 'ar') {
    return {
      title: 'شروط الاستخدام — SkillQuest',
      subtitle:
        'تحكم هذه الشروط استخدامك لمنصة SkillQuest التعليمية، والاشتراكات، والمدفوعات عبر شبكة Pi، وإعلانات المكافآت.',
      sections: [
        {
          title: '01. القبول والأهلية',
          paragraphs: [
            'بوصولك إلى منصة SkillQuest أو تسجيل دخولك عبر شبكة Pi Network أو Google، فإنك توافق على الالتزام بشروط الاستخدام هذه وسياسة الخصوصية المرتبطة بها.',
            'يجب أن تكون مؤهلاً قانونياً لاستخدام خدمات الويب ومحفظة Pi الرقمية وفق القوانين المعمول بها في بلدك.',
          ],
        },
        {
          title: '02. طبيعة الخدمة التعليمية',
          paragraphs: [
            'تقدّم SkillQuest مناهج تعليمية تفاعلية ومهام تطبيقية وأدوات شرح وتقييم بالذكاء الاصطناعي في اللغات والبرمجة والأعمال.',
            'المحتوى التعليمي والملاحظات الذكية مخصّصة لأغراض التعلّم والتدريب المهني ولا تُعد بديلاً عن الشهادات الأكاديمية الرسمية أو الاستشارات المالية أو القانونية أو الطبية المعتمدة.',
          ],
        },
        {
          title: '03. الحسابات والمصادقة',
          paragraphs: [
            'أنت مسؤول عن الحفاظ على أمان حسابك في Pi Network أو Google وعن أي نشاط يتم من خلال جلستك الموثّقة.',
            'يُحظر انتحال شخصية الآخرين أو إنشاء حسابات آلية بغرض استغلال نقاط الخبرة أو المكافآت.',
          ],
        },
        {
          title: '04. مدفوعات شبكة Pi والباقات الشهرية المصغّرة',
          paragraphs: [
            'تدعم المنصة مدفوعات Pi الحقيقية على الشبكة الرئيسية (Mainnet) ووضع الاختبار الرسمي عند التشغيل في Pi Sandbox، ولا تُضاف أي أرصدة دون عملية دفع موثّقة:',
          ],
          bullets: [
            'الوصول المجاني (0 π): يمنح الرائد الجديد أول درسين من مسار واحد للبدء والتجربة الكاملة قبل الترقية.',
            'باقات الاشتراك المصغّرة (30 يوماً): الباقة الأساسية Starter (0.0569 π) لفتح المسار الأول ومسارات الذكاء الاصطناعي والتسويق، باقة النمو Growth (0.0921 π) لفتح جميع المجالات الـ10 بالكامل، وباقة الرواد برو الصوتية Pioneer Pro Live (0.314 π) التي تضيف التحدث الصوتي الحي المباشر مع المعلم الذكي وشرائح HD وأعلى تعزيز XP والتعدين.',
            'الإيداع والسحب الحقيقي: تتم الإيداعات عبر بوابة Pi Payments وتُعالج طلبات السحب نحو حساب Pi المرتبط بالرائد (أو عنوان محفظة يحدده) عبر خادم المنصة وبوابة الدفع المعتمدة.',
            'نهائية معاملات البلوكشين: تصبح معاملات Mainnet المكتملة والموقّعة من محفظتك نهائية؛ وفي حال حدوث خلل تقني أثناء إتمام الدفع يُرجى مراسلتنا برقم المعاملة (paymentId / txid) للمراجعة الفورية.',
          ],
        },
        {
          title: '05. توكن SQT والتعدين المستدام (24 ساعة)',
          paragraphs: [
            'يوفر التطبيق نظام تعدين مستدام لتوكن SQT بمعدل منخفض ومتوازن (دورة كل 24 ساعة إضافةً لمكافآت مصغّرة لإتمام الدروس) تُحفظ في سجل كل حساب ومزامنته السحابية.',
            'لا يمثل توكن SQT عملة نقدية مضمونة أو التزاماً مالياً أو أداة استثمارية خارجية ما لم يُعلن رسمياً خلاف ذلك ضمن خريطة طريق التطبيق.',
          ],
        },
        {
          title: '06. شبكة إعلانات Pi والحضور اليومي المرتبط بالتقويم',
          paragraphs: [
            'يرتبط تسجيل الحضور اليومي بتاريخ التقويم الفعلي (مرة واحدة يومياً لليوم الحالي فقط). في حال فوات يوم سابق من الأسبوع، يمكن للرائد تعويضه طوعاً بمشاهدة إعلان مكافآت Pi بعد التحقق منه خادمياً.',
            'يُحظر استخدام أدوات التحايل أو التكرار الآلي لمحاولات الحصول على مكافآت الإعلانات.',
          ],
        },
        {
          title: '07. الاستخدام المقبول وحقوق المحتوى',
          paragraphs: [
            'يحتفظ المتعلمون بملكية المشاريع والأكواد والحلول التي ينشئونها في معرض أعمالهم، مع منح SkillQuest ترخيصاً محدوداً لعرضها وحفظها ضمن حسابهم أو ملفهم العام إذا اختاروا مشاركتها.',
            'يُمنع استخدام المنصة أو الاستوديو الذكي لإرسال محتوى غير قانوني أو ضار أو لمحاولة اختراق واجهات الخادم أو استنزافها.',
          ],
        },
        {
          title: '08. إخلاء المسؤولية وحدودها والتواصل',
          paragraphs: [
            'تُقدّم المنصة "كما هي" و"حسب التوافر" مع سعي مستمر للاستقرار والدقة، ولا نضمن خلو الخدمة من الانقطاعات الطارئة لدى مزوّدي البنية السحابية أو شبكة البلوكشين.',
            `للدعم الفني أو النزاعات المتعلقة بالمدفوعات أو شروط الاستخدام، تواصل معنا عبر البريد (${CONTACT_EMAIL}) أو الحساب الرسمي (${OFFICIAL_PI_HANDLE}) أو مركز الدعم داخل التطبيق.`,
          ],
        },
      ],
    };
  }

  return {
    title: 'Terms of Service — SkillQuest',
    subtitle:
      'These Terms of Service govern your access to and use of SkillQuest, including AI-powered curricula, Pi Network payments, subscriptions, and Pi Developer Ad Network rewards.',
    sections: [
      {
        title: '01. Acceptance of Terms & Eligibility',
        paragraphs: [
          'By accessing SkillQuest or signing in with Pi Network or Google, you agree to be bound by these Terms of Service and our Privacy Policy.',
          'You represent that you are legally eligible to use online educational platforms and, where applicable, interact with Pi Network Wallet features under the laws of your jurisdiction.',
        ],
      },
      {
        title: '02. Educational Platform Scope',
        paragraphs: [
          'SkillQuest provides interactive skill curricula, practical project quests, portfolio tools, and AI-guided instruction and feedback across languages, technology, and business.',
          'All lessons, AI mentor responses, and evaluations are provided for educational and skill-building purposes only and do not constitute accredited academic degrees, financial advice, legal counsel, or medical guidance.',
        ],
      },
      {
        title: '03. Accounts & Security',
        paragraphs: [
          'You are responsible for safeguarding access to your Pi Network or Google account and for all activity conducted under your authenticated session.',
          'Automated account creation, impersonation, or manipulation of XP, streaks, or verification mechanisms is strictly prohibited.',
        ],
      },
      {
        title: '04. Pi Network Payments & Micro-Subscriptions',
        paragraphs: [
          'SkillQuest supports real Pi transactions on Pi Mainnet (and Test-Pi only when running explicitly in Pi Sandbox). No Pi balance is minted without a verified payment:',
        ],
        bullets: [
          'Free Tier (0 π): Includes preview access to the opening 2 lessons of 1 starter track so Pioneers can experience the AI classroom before upgrading.',
          '30-Day Micro-Subscription Plans: Starter (0.0569 π) unlocks your full starter track plus AI & Digital Marketing tracks; Growth (0.0921 π) unlocks all 10 career domains and coaching memory; Pioneer Pro Live (0.314 π) unlocks Real-Time Live Voice AI tutoring, HD visual slides, +25% XP, and +35% SQT mining boost.',
          'Deposits & Withdrawals: Wallet deposits execute through official server-verified Pi Payments, and withdrawals default to your authenticated Pi @username or custom recipient address through our payout endpoint.',
          'Blockchain Finality & Support: Completed on-chain Pi transactions signed in Pi Wallet are final. If a technical interruption delays fulfillment, contact us with your paymentId or txid for prompt resolution.',
        ],
      },
      {
        title: '05. Sustainable 24-Hour SQT Mining',
        paragraphs: [
          'SkillQuest operates a low-emission, sustainable 24-hour SQT mining cycle alongside small lesson completion rewards synced to each user account.',
          'SQT does not constitute legal tender, equity, investment advice, or a guaranteed redeemable financial asset.',
        ],
      },
      {
        title: '06. Pi Developer Ad Network & Calendar Check-Ins',
        paragraphs: [
          'Daily check-ins follow your real calendar date (claimable once per current day). Any genuinely missed earlier weekday may be restored voluntarily through a server-verified Pi Rewarded Ad.',
          'Attempting to spoof, replay, or automate ad reward completions violates these Terms and may result in reward revocation.',
        ],
      },
      {
        title: '07. Acceptable Use & Intellectual Property',
        paragraphs: [
          'SkillQuest curricula, software, visuals, and branding remain the intellectual property of SkillQuest. You retain full ownership of original projects, code, and deliverables you create and submit, granting SkillQuest only the license needed to store and display them inside your account or shared portfolio.',
          'You agree not to abuse backend endpoints, bypass rate limits, scrape platform content at scale, or submit unlawful, malicious, or infringing material.',
        ],
      },
      {
        title: '08. Disclaimers, Liability & Contact',
        paragraphs: [
          'SkillQuest is provided on an "as is" and "as available" basis. While we strive for continuous reliability, we are not liable for third-party outages, Pi Blockchain congestion, or indirect damages arising from platform use.',
          `Questions regarding these Terms or payment support may be sent via ${CONTACT_EMAIL}, ${OFFICIAL_PI_HANDLE}, or our in-app support section.`,
        ],
      },
    ],
  };
}

interface LegalPageProps {
  mode: 'privacy' | 'terms';
}

function LegalDocumentView({ mode }: LegalPageProps) {
  const { preferredLanguage, navigate } = useSkillQuest();
  const { isAuthenticated } = useAuth();
  const { user: piUser } = usePiUser();
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isRtl = preferredLanguage === 'ar';
  const isSignedIn = isAuthenticated || Boolean(piUser);
  const ui = getUiCopy(preferredLanguage);

  const t = <T,>(map: Record<LearningLanguage, T>): T =>
    translateTriOrMulti(preferredLanguage, map);

  const doc =
    mode === 'privacy'
      ? getPrivacyContent(preferredLanguage)
      : getTermsContent(preferredLanguage);

  const canonicalPath = mode === 'privacy' ? '/privacy' : '/terms';
  const fullUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${canonicalPath}`
      : `https://skill-quest-mainnet1.vercel.app${canonicalPath}`;

  const handleCopyUrl = async () => {
    const ok = await copyText(fullUrl);
    if (ok) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="max-w-4xl mx-auto px-4 md:px-6 pt-24 pb-16 space-y-8">
      {/* Top Action & Breadcrumb Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <button
          type="button"
          onClick={() => navigate(isSignedIn ? 'dashboard' : 'landing')}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-white/15 bg-[#0D1326] hover:border-[#8B5CF6]/55 text-xs sm:text-sm font-semibold text-[#F3F4F6] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          {isRtl ? (
            <ArrowRight className="w-4 h-4 text-[#B6F36A]" aria-hidden="true" />
          ) : (
            <ArrowLeft className="w-4 h-4 text-[#B6F36A]" aria-hidden="true" />
          )}
          <span>
            {t({
              en: isSignedIn ? 'Back to Dashboard' : 'Back to Home',
              ar: isSignedIn ? 'العودة للوحة التحكم' : 'العودة للرئيسية',
              fr: 'Retour',
              es: 'Volver',
              de: 'Zurück',
              tr: 'Geri Dön',
            })}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <a
            href={mode === 'privacy' ? '/terms' : '/privacy'}
            onClick={(e) => {
              e.preventDefault();
              navigate(mode === 'privacy' ? 'terms' : 'privacy');
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-white/12 bg-[#0B1022] hover:border-[#38BDF8]/50 text-xs sm:text-sm font-medium text-[#D1D5DB] hover:text-[#F3F4F6] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            {mode === 'privacy' ? (
              <FileText className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#B6F36A]" aria-hidden="true" />
            )}
            <span>
              {mode === 'privacy' ? ui.nav.termsOfService : ui.nav.privacyPolicy}
            </span>
          </a>
        </div>
      </div>

      {/* Document Header */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9CA3AF] font-mono-num tabular-nums">
          <span>SkillQuest</span>
          <span aria-hidden="true">·</span>
          <span>
            {t({
              en: `Effective ${EFFECTIVE_DATE}`,
              ar: `تاريخ السريان: ${EFFECTIVE_DATE}`,
              fr: `En vigueur : ${EFFECTIVE_DATE}`,
              es: `Vigente: ${EFFECTIVE_DATE}`,
              de: `Stand: ${EFFECTIVE_DATE}`,
              tr: `Yürürlük: ${EFFECTIVE_DATE}`,
            })}
          </span>
          <span aria-hidden="true">·</span>
          <span dir="ltr">{canonicalPath}</span>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F8FAFC] text-balance">
          {doc.title}
        </h1>

        <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed max-w-3xl">
          {doc.subtitle}
        </p>

        {/* Shareable / Developer Portal Direct URL Box */}
        <div className="rounded-xl border border-white/10 bg-[#0B1022] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-medium text-[#9CA3AF]">
              {t({
                en: 'Dedicated Official Page URL',
                ar: 'الرابط الرسمي المباشر لهذه الصفحة',
                fr: 'URL officielle dédiée',
                es: 'URL oficial dedicada',
                de: 'Offizielle Seiten-URL',
                tr: 'Resmî Sayfa Bağlantısı',
              })}
            </p>
            <p dir="ltr" className="text-xs sm:text-sm font-mono-num text-[#7DD3FC] truncate">
              {fullUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-white/15 bg-[#0D1326] hover:border-[#38BDF8]/55 text-xs font-semibold text-[#F3F4F6] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {copiedUrl ? (
              <Check className="w-3.5 h-3.5 text-[#B6F36A]" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
            )}
            <span>
              {copiedUrl
                ? t({
                    en: 'Copied',
                    ar: 'تم النسخ',
                    fr: 'Copié',
                    es: 'Copiado',
                    de: 'Kopiert',
                    tr: 'Kopyalandı',
                  })
                : t({
                    en: 'Copy URL',
                    ar: 'نسخ الرابط',
                    fr: 'Copier le lien',
                    es: 'Copiar URL',
                    de: 'URL kopieren',
                    tr: 'Bağlantıyı Kopyala',
                  })}
            </span>
          </button>
        </div>
      </header>

      {/* Main Legal Body */}
      <article className="rounded-2xl border border-white/10 bg-[#0B1022] divide-y divide-white/10">
        {doc.sections.map((section) => (
          <section key={section.title} className="p-5 sm:p-7 space-y-3">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC]">
              {section.title}
            </h2>
            <div className="space-y-2.5 text-sm sm:text-[15px] text-[#D1D5DB] leading-relaxed">
              {section.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
            {section.bullets && section.bullets.length > 0 && (
              <ul className="space-y-2 pt-1 text-sm sm:text-[15px] text-[#CBD5E1] leading-relaxed list-disc ps-5">
                {section.bullets.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </article>

      {/* Official 3-Channel Contact Card */}
      <div className="rounded-2xl border border-white/10 bg-[#0B1022] p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <p className="font-display text-base font-bold text-[#F8FAFC]">
            {t({
              en: 'Official SkillQuest Support Channels',
              ar: 'قنوات الدعم والتواصل الرسمية — SkillQuest',
              fr: 'Canaux d’assistance officiels SkillQuest',
              es: 'Canales oficiales de soporte SkillQuest',
              de: 'Offizielle SkillQuest-Supportkanäle',
              tr: 'Resmî SkillQuest Destek Kanalları',
            })}
          </p>
          <p className="text-xs sm:text-sm text-[#9CA3AF]">
            {t({
              en: 'Reach us through our dedicated support email, official Pi Network handle, or directly inside your Profile & Wallet support center.',
              ar: 'تواصل معنا عبر بريد الدعم الرسمي، أو الحساب الرسمي على شبكة Pi، أو من مركز الدعم داخل صفحتي الملف الشخصي والمحفظة.',
              fr: 'Contactez-nous par e-mail officiel, identifiant Pi officiel ou depuis le centre d’assistance intégré.',
              es: 'Contáctanos por correo oficial, usuario oficial de Pi o el centro de soporte dentro de la app.',
              de: 'Erreiche uns über Support-E-Mail, offiziellen Pi-Handle oder das In-App-Supportcenter.',
              tr: 'Resmî destek e-postası, Pi kullanıcı adımız veya uygulama içi destek bölümünden bize ulaşın.',
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            dir="ltr"
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-white/15 bg-[#0D1326] hover:border-[#8B5CF6]/55 text-xs font-mono-num font-semibold text-[#F3F4F6] flex items-center gap-2.5 transition-colors"
          >
            <Mail className="w-4 h-4 text-[#B6F36A] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[10px] text-[#9CA3AF] font-sans uppercase">Support Email</p>
              <p className="truncate">{CONTACT_EMAIL}</p>
            </div>
          </a>

          <div
            dir="ltr"
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-white/15 bg-[#0D1326] text-xs font-mono-num font-semibold text-[#FDE68A] flex items-center gap-2.5"
          >
            <ShieldCheck className="w-4 h-4 text-[#FBBF24] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[10px] text-[#9CA3AF] font-sans uppercase">Official Pi Handle</p>
              <p className="truncate">{OFFICIAL_PI_HANDLE}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(isSignedIn ? 'profile' : 'landing')}
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-white/15 bg-[#0D1326] hover:border-[#38BDF8]/55 text-xs font-semibold text-[#BAE6FD] flex items-center gap-2.5 text-start transition-colors"
          >
            <FileText className="w-4 h-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[10px] text-[#9CA3AF] uppercase">
                {t({
                  en: 'In-App Support',
                  ar: 'الدعم داخل التطبيق',
                  fr: 'Support intégré',
                  es: 'Soporte en la app',
                  de: 'In-App-Support',
                  tr: 'Uygulama İçi Destek',
                })}
              </p>
              <p className="truncate">
                {t({
                  en: isSignedIn ? 'Open Profile & Wallet Help' : 'Sign in for Support',
                  ar: isSignedIn ? 'فتح مركز المساعدة' : 'سجّل الدخول للدعم',
                  fr: 'Ouvrir l’assistance',
                  es: 'Abrir centro de ayuda',
                  de: 'Hilfecenter öffnen',
                  tr: 'Yardım Merkezini Aç',
                })}
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return <LegalDocumentView mode="privacy" />;
}

export function TermsOfServicePage() {
  return <LegalDocumentView mode="terms" />;
}
