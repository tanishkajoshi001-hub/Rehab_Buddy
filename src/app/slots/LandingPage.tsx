import React from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { APP_ROUTES } from '../../shared/contracts';
import { useAppShell } from '../providers/useAppShell';

const TEMPLATE_IMAGES = {
  hero: '/images/landing/hero-rehab-mediapipe.jpg',
  cardFlexion: '/images/landing/card-elbow-flexion.jpg',
  cardPronation: '/images/landing/card-forearm-rotation.jpg',
  cardHolds: '/images/landing/card-safe-holds.jpg',
  deviceMockup: 'https://media.swipepages.com/2020/5/image-2-1000.png',
  homeWorkout: '/images/landing/card-safe-holds.jpg',
  expertCoach: 'https://media.swipepages.com/2020/5/rectangle-2-1-1000.jpg',
  testimonial: 'https://media.swipepages.com/2020/5/group-58-500.jpg',
  bottomCta: '/images/landing/hero-rehab-mediapipe.jpg',
};

export const LandingPage: React.FC = () => {
  const { language, navigate } = useAppShell();
  const isHi = language === 'hi';

  return (
    <div className="bg-[#090909] text-white font-body selection:bg-[#FFD31D] selection:text-[#090909]">
      {/* 1. HERO SECTION */}
      <section className="relative min-h-[620px] lg:min-h-[700px] flex items-center overflow-hidden border-b border-white/10">
        <img
          src={TEMPLATE_IMAGES.hero}
          alt={isHi ? 'घर पर फिजियोथेरेपी और रिकवरी अभ्यास' : 'Home rehabilitation and guided movement training'}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#090909] via-[#090909]/85 to-[#090909]/35"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD31D]/15 border border-[#FFD31D]/40 text-[#FFD31D] text-xs font-semibold uppercase tracking-widest">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{isHi ? '100% ऑन-डिवाइस एआई • कोई वीडियो अपलोड नहीं' : '100% On-Device AI • Zero Video Upload'}</span>
            </div>

            <h2 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold uppercase tracking-tight leading-[0.95] text-white">
              {isHi ? (
                <>
                  घर से <span className="text-[#FFD31D]">रिकवर</span> करें
                </>
              ) : (
                <>
                  RECOVER FROM <span className="text-[#FFD31D]">HOME</span>
                </>
              )}
            </h2>

            <p className="text-base sm:text-lg text-zinc-200 max-w-xl leading-relaxed">
              {isHi
                ? 'फ्रैक्चर रिकवरी के लिए ब्राउज़र-आधारित एआई फिजियोथेरेपी कोच। लाइव कैमरा पोस्चर गाइडेंस, रेप काउंटिंग और डॉक्टर-निर्धारित ROM लक्ष्य — सीधे आपके डिवाइस पर।'
                : 'Guided AI physiotherapy for fracture recovery right in your browser. Real-time camera posture coaching, automatic rep & hold counting, and clinician-set ROM targets.'}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate(APP_ROUTES.AUTH)}
                className="min-h-[48px] px-7 py-3.5 bg-[#FFD31D] hover:bg-[#f5c400] text-[#090909] font-display font-bold uppercase tracking-wider text-base rounded-sm inline-flex items-center gap-2 transition-colors shadow-lg shadow-[#FFD31D]/20"
                data-testid="landing-get-started-btn"
              >
                <span>{isHi ? 'शुरू करें (Let’s Get Started)' : "Let's Get Started"}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-zinc-400 tracking-wide">
              {isHi
                ? 'कोई ऐप इंस्टॉल नहीं • ऑफ़लाइन-रेडी • अंग्रेज़ी और हिंदी वॉइस कोचिंग'
                : 'No app install required • Works offline • English & Hindi voice coaching'}
            </p>
          </div>
        </div>
      </section>

      {/* 2. VALUE PROPS + EDITORIAL QUOTE */}
      <section className="py-14 bg-[#0b0b0b] border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="text-center space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#FFD31D]">
              {isHi ? 'सुरक्षित और सटीक रिकवरी' : 'Built For Fracture Recovery'}
            </p>
            <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
              {isHi ? 'घर पर सही तरीके से अभ्यास करने का समय' : "IT'S TIME TO RECOVER SMARTER"}
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: Activity,
                title: isHi ? 'बिना उपकरण के अभ्यास' : 'Guided Home Sessions',
                desc: isHi
                  ? 'कोहनी और अग्रभाग की रिकवरी के लिए स्पष्ट विज़ुअल और वॉइस निर्देश।'
                  : 'Clear visual & voice cues for elbow and forearm mobility without bulky clinic gear.',
              },
              {
                icon: Sparkles,
                title: isHi ? 'रीयल-टाइम एआई ट्रैकिंग' : 'On-Device AI Pose Coach',
                desc: isHi
                  ? 'मीडियापाइप से सीधे ब्राउज़र में जॉइंट एंगल और रिपीटिशन काउंटिंग।'
                  : 'MediaPipe PoseLandmarker measures joint angles and reps locally in your browser.',
              },
              {
                icon: Stethoscope,
                title: isHi ? 'डॉक्टर-निर्धारित सुरक्षा' : 'Clinician Pain & ROM Guard',
                desc: isHi
                  ? '0–10 VAS दर्द सीमा और डॉक्टर पोर्टल के साथ सुरक्षित रिकवरी लक्ष्य।'
                  : '0–10 VAS pain safety cutoff and clinician-prescribed ROM targets via Doctor Portal.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-[#16171a] border border-white/10 rounded-md p-6 flex flex-col gap-3"
              >
                <div className="w-11 h-11 rounded-sm bg-[#FFD31D] text-[#090909] flex items-center justify-center">
                  <item.icon className="w-6 h-6" aria-hidden="true" />
                </div>
                <h4 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                  {item.title}
                </h4>
                <p className="text-sm text-zinc-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <blockquote className="max-w-3xl mx-auto text-center pt-4 border-t border-white/10">
            <p className="text-lg sm:text-xl italic text-zinc-200">
              {isHi
                ? '“दैनिक फिजियोथेरेपी को घर पर सुरक्षित, निजी और आसान बनाने के लिए डिज़ाइन किया गया।”'
                : '“Designed to make daily physiotherapy safer, private, and measurable from your own living room.”'}
            </p>
          </blockquote>
        </div>
      </section>

      {/* 2B. IMPACT NUMBERS & 4-STEP CLOSED-LOOP WORKFLOW */}
      <section
        className="py-16 bg-[#101214] border-b border-white/10"
        data-testid="landing-walkthrough-section"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#FFD31D]">
              {isHi ? 'समस्या और समाधान' : 'Why RehabBuddy & How It Works'}
            </p>
            <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
              {isHi
                ? 'क्लिनिक से घर तक सुरक्षित रिकवरी'
                : 'FROM CLINIC PRESCRIPTION TO SAFE HOME RECOVERY'}
            </h3>
            <p className="text-sm text-zinc-300">
              {isHi
                ? 'नियंत्रित बायोमैकेनिक्स और दो-तरफ़ा एआई वॉइस एजेंट का संयोजन — बिना किसी हेलुसिनेशन के।'
                : 'Combining deterministic MediaPipe biomechanics with a two-way Gemini + Gnani voice agent.'}
            </p>
          </div>

          {/* Impact Numbers */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                stat: '2.4B+',
                label: isHi ? 'वैश्विक रिहैब आवश्यकता' : 'Need Rehab Globally',
                sub: isHi ? 'WHO के अनुसार हर 3 में 1 व्यक्ति' : '1 in 3 people worldwide (WHO)',
              },
              {
                stat: '65–70%',
                label: isHi ? 'घर पर अभ्यास छोड़ने की दर' : 'Home Drop-Off Rate',
                sub: isHi ? 'निगरानी के बिना पहले 3 हफ्तों में' : 'Without live supervision',
              },
              {
                stat: '33 pts',
                label: isHi ? 'लाइव पोस्चर और फॉर्म जांच' : 'Live Pose Landmarks',
                sub: isHi ? 'झुकाव, कंधा, कोहनी और घुटना जांच' : 'Catches lean, hike, drift & speed',
              },
              {
                stat: '<250ms',
                label: isHi ? 'दो-तरफ़ा वॉइस और पेन गार्ड' : 'Two-Way AI + Pain Gate',
                sub: isHi ? 'अंग्रेज़ी और हिंदी में तुरंत मार्गदर्शन' : 'EN/HI cues + doctor pain alerts',
              },
            ].map((item) => (
              <div
                key={item.stat}
                className="bg-[#16181c] border border-white/10 rounded-md p-5 space-y-1.5"
              >
                <div className="font-display text-3xl font-bold text-[#FFD31D]">
                  {item.stat}
                </div>
                <div className="text-sm font-semibold text-white">{item.label}</div>
                <div className="text-xs text-zinc-400">{item.sub}</div>
              </div>
            ))}
          </div>

          {/* 4-Step End-to-End Walkthrough */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                title: isHi ? 'डॉक्टर डैशबोर्ड और 4-अंकीय कोड' : 'Doctor Prescribes & Shares Code',
                desc: isHi
                  ? 'डॉक्टर व्यायाम, रेप्स, साइड और दर्द सीमा तय कर 4-अंकीय कोड कॉपी करके मरीज को देते हैं।'
                  : 'Doctor sets exercises, reps, side, and pain threshold, then copies a 4-digit access code.',
              },
              {
                step: '02',
                title: isHi ? 'अभ्यास से पहले दर्द जांच' : 'Pre-Workout Pain Safety Gate',
                desc: isHi
                  ? 'मरीज 0–10 दर्द स्कोर चुनता है। सीमा से अधिक दर्द होने पर सत्र रुक जाता है और डॉक्टर को अलर्ट जाता है।'
                  : 'Patient logs 0–10 pain before starting. High pain locks the workout and alerts the doctor.',
              },
              {
                step: '03',
                title: isHi ? 'सख्त पोस्चर + दो-तरफ़ा वॉइस' : 'Strict Posture & Two-Way AI',
                desc: isHi
                  ? 'गलत मुद्रा पकड़कर सुधार का तरीका बताता है और Gemini + Gnani से मरीज के सवालों का जवाब देता है।'
                  : 'Flags bad form with how-to-improve tips and answers patient questions in EN/HI.',
              },
              {
                step: '04',
                title: isHi ? 'पोस्ट-दर्द और डॉक्टर सिंक' : 'Post-Pain & Doctor Sync',
                desc: isHi
                  ? 'सत्र के बाद दर्द स्तर, सटीकता और पूरे रेप्स अपने आप डॉक्टर डैशबोर्ड में सिंक हो जाते हैं।'
                  : 'Post-session pain, reps, and accuracy sync straight back to the Doctor Dashboard.',
              },
            ].map((flow) => (
              <div
                key={flow.step}
                className="bg-[#16181c] border border-white/10 rounded-md p-5 flex flex-col gap-2.5"
              >
                <span className="inline-flex w-fit px-2.5 py-0.5 rounded-sm bg-[#FFD31D]/15 border border-[#FFD31D]/40 text-[#FFD31D] text-xs font-bold tracking-wider">
                  STEP {flow.step}
                </span>
                <h4 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                  {flow.title}
                </h4>
                <p className="text-xs text-zinc-300 leading-relaxed">{flow.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. FIND WHAT FITS YOU — 3 PROGRAM CARDS */}
      <section className="py-16 bg-[#090909] border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
              {isHi ? 'अपनी रिकवरी के अनुसार चुनें' : 'FIND WHAT FITS YOUR RECOVERY'}
            </h3>
            <p className="text-sm sm:text-base text-zinc-300">
              {isHi
                ? 'चाहे आप शुरुआती चरण में हों या रेंज ऑफ मोशन बढ़ा रहे हों, हर अभ्यास आपकी गति के अनुसार है।'
                : 'Whether you are starting gentle post-cast mobility or rebuilding full range of motion, follow guided upper-limb protocols.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                img: TEMPLATE_IMAGES.cardFlexion,
                tag: isHi ? 'रेंज ऑफ मोशन' : 'MOBILITY & ROM',
                title: isHi ? 'एल्बो फ्लेक्शन एवं एक्सटेंशन' : 'Elbow Flexion & Extension',
                desc: isHi
                  ? 'सटीक कोण माप के साथ कोहनी मोड़ने और सीधा करने का अभ्यास।'
                  : 'Track real-time elbow bend and extension angles with automatic rep detection.',
              },
              {
                img: TEMPLATE_IMAGES.cardPronation,
                tag: isHi ? 'फोर्म और नियंत्रण' : 'CONTROL & ROTATION',
                title: isHi ? 'फोरआर्म रोटेशन कोचिंग' : 'Forearm Supination & Pronation',
                desc: isHi
                  ? 'स्थिर होल्ड टाइमर और संतुलित गति मार्गदर्शन के साथ अभ्यास।'
                  : 'Guided wrist-and-forearm rotation drills with steady hold timers and posture cues.',
              },
              {
                img: TEMPLATE_IMAGES.cardHolds,
                tag: isHi ? 'दर्द-सुरक्षित होल्ड' : 'PAIN-SAFE HOLDS',
                title: isHi ? 'सुरक्षित आइसोमेट्रिक होल्ड' : 'Guided Safe-Zone Holds',
                desc: isHi
                  ? 'दर्द बढ़ने पर तुरंत रुकने की चेतावनी और डॉक्टर रिपोर्ट सिंक।'
                  : 'Built-in 0–10 VAS pain check stops the session safely if discomfort spikes.',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="group bg-[#16171a] border border-white/10 rounded-md overflow-hidden flex flex-col"
              >
                <div className="relative h-56 overflow-hidden bg-zinc-900">
                  <img
                    src={card.img}
                    alt={card.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#16171a] via-transparent to-transparent" />
                  <span className="absolute bottom-3 left-4 px-2.5 py-1 bg-[#FFD31D] text-[#090909] font-display text-xs font-bold uppercase tracking-wider rounded-sm">
                    {card.tag}
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h4 className="font-display text-xl font-bold uppercase tracking-wide text-white mb-1.5">
                      {card.title}
                    </h4>
                    <p className="text-sm text-zinc-300 leading-relaxed">{card.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => navigate(APP_ROUTES.PATIENT)}
              className="min-h-[48px] px-8 py-3.5 bg-[#FFD31D] hover:bg-[#f5c400] text-[#090909] font-display font-bold uppercase tracking-wider text-base rounded-sm inline-flex items-center gap-2 transition-colors"
            >
              <span>{isHi ? 'रिकवरी सत्र शुरू करें' : 'Start Recovery Session'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 4. TRAIN YOUR WAY — SPLIT DEVICE SHOWCASE */}
      <section className="py-16 bg-[#111215] border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="relative">
            <img
              src={TEMPLATE_IMAGES.homeWorkout}
              alt={isHi ? 'लैपटॉप या मोबाइल पर होम रिहैब' : 'Home workout and rehab session on any device'}
              className="w-full h-[340px] object-cover rounded-md border border-white/10 shadow-xl"
              loading="lazy"
            />
            <img
              src={TEMPLATE_IMAGES.deviceMockup}
              alt={isHi ? 'मल्टी-डिवाइस इंटरफ़ेस प्रीव्यू' : 'RehabBuddy multi-device interface preview'}
              className="hidden sm:block w-56 rounded-md shadow-2xl border border-white/15 absolute -bottom-6 -right-4 bg-[#090909]"
              loading="lazy"
            />
          </div>

          <div className="space-y-5">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#FFD31D]">
              {isHi ? 'कहीं भी, कभी भी' : 'Any Browser • Any Device'}
            </p>
            <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
              {isHi ? 'अपने तरीके से अभ्यास करें' : 'TRAIN YOUR WAY AT HOME'}
            </h3>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              {isHi
                ? 'लैपटॉप, टैबलेट या मोबाइल से सीधे जुड़ें। आपका कैमरा डेटा कभी भी आपके डिवाइस से बाहर नहीं जाता।'
                : 'Open from your laptop, tablet, or phone webcam. All pose inference runs locally in WebAssembly with zero cloud video streaming.'}
            </p>

            <ul className="space-y-2.5 text-sm text-zinc-200">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#FFD31D] shrink-0" aria-hidden="true" />
                <span>{isHi ? 'ऑफ़लाइन प्रोग्रेस सेव और सिंक क्यू' : 'Offline-first session history & sync queue'}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#FFD31D] shrink-0" aria-hidden="true" />
                <span>{isHi ? 'अंग्रेज़ी और हिंदी में वॉइस कोचिंग' : 'Bilingual English & Hindi voice coaching'}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#FFD31D] shrink-0" aria-hidden="true" />
                <span>{isHi ? 'डेमो मोड और लाइव कैमरा दोनों उपलब्ध' : 'Live webcam mode + instant demo mode'}</span>
              </li>
            </ul>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigate(APP_ROUTES.TRACKING)}
                className="min-h-[46px] px-7 py-3 bg-[#FFD31D] hover:bg-[#f5c400] text-[#090909] font-display font-bold uppercase tracking-wider text-sm rounded-sm transition-colors"
              >
                {isHi ? 'कैमरा सेटअप खोलें' : 'Open Camera Setup'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. EXPERT / CLINICIAN GUIDANCE + STATS */}
      <section className="py-16 bg-[#090909] border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#FFD31D]">
              {isHi ? 'डॉक्टर और फिजियोथेरेपिस्ट पोर्टल' : 'Clinician-Connected Recovery'}
            </p>
            <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
              {isHi ? 'हर कदम पर विशेषज्ञ मार्गदर्शन' : 'EXPERT CLINICIANS GUIDE EVERY STEP'}
            </h3>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              {isHi
                ? 'डॉक्टर पोर्टल के माध्यम से आपके चिकित्सक ROM लक्ष्य निर्धारित कर सकते हैं, नियमितता ट्रैक कर सकते हैं और दर्द अलर्ट की समीक्षा कर सकते हैं।'
                : 'Physiotherapists can review adherence, inspect pain-threshold alerts, and prescribe tailored range-of-motion targets directly from the Doctor Portal.'}
            </p>

            {/* 3 Big Yellow Stats (Tribe Fitness signature block) */}
            <div className="grid grid-cols-3 gap-4 py-4 border-y border-white/10">
              <div>
                <div className="font-display text-3xl sm:text-4xl font-bold text-[#FFD31D]">30 FPS</div>
                <p className="text-xs uppercase tracking-wider text-zinc-400 mt-1">
                  {isHi ? 'लाइव ट्रैकिंग' : 'Live Pose AI'}
                </p>
              </div>
              <div>
                <div className="font-display text-3xl sm:text-4xl font-bold text-[#FFD31D]">100%</div>
                <p className="text-xs uppercase tracking-wider text-zinc-400 mt-1">
                  {isHi ? 'निजी (ऑन-डिवाइस)' : 'On-Device'}
                </p>
              </div>
              <div>
                <div className="font-display text-3xl sm:text-4xl font-bold text-[#FFD31D]">0–10</div>
                <p className="text-xs uppercase tracking-wider text-zinc-400 mt-1">
                  {isHi ? 'VAS दर्द सुरक्षा' : 'VAS Safety'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate(APP_ROUTES.DOCTOR)}
              className="min-h-[46px] px-7 py-3 bg-[#FFD31D] hover:bg-[#f5c400] text-[#090909] font-display font-bold uppercase tracking-wider text-sm rounded-sm inline-flex items-center gap-2 transition-colors"
            >
              <span>{isHi ? 'डॉक्टर पोर्टल खोलें' : 'Open Doctor Portal'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div>
            <img
              src={TEMPLATE_IMAGES.expertCoach}
              alt={isHi ? 'विशेषज्ञ फिजियोथेरेपी मार्गदर्शन' : 'Expert physiotherapy guidance'}
              className="w-full h-[380px] object-cover rounded-md border border-white/10 shadow-xl"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      {/* 6. TESTIMONIAL */}
      <section className="py-16 bg-[#111215] border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center gap-8">
          <img
            src={TEMPLATE_IMAGES.testimonial}
            alt="Aline James"
            className="w-36 h-36 sm:w-44 sm:h-44 rounded-full object-cover border-4 border-[#FFD31D] shrink-0 shadow-lg"
            loading="lazy"
          />
          <div className="space-y-3 text-center md:text-left">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#FFD31D]">
              {isHi ? 'रिकवरी अनुभव' : 'Recovery Story'}
            </p>
            <p className="text-lg sm:text-xl text-zinc-100 italic leading-relaxed">
              {isHi
                ? '“इसने शारीरिक, मानसिक और भावनात्मक रूप से मेरी रिकवरी में बड़ा बदलाव लाया। घर पर सही फॉर्म के साथ अभ्यास करने से आत्मविश्वास लौट आया।”'
                : '“This has been a game changer physically, mentally, and emotionally. Having real-time posture feedback at home gave me confidence throughout recovery.”'}
            </p>
            <div>
              <p className="font-display text-lg font-bold uppercase tracking-wider text-white">
                ALINE JAMES
              </p>
              <p className="text-xs text-zinc-400">
                {isHi ? 'होम रिकवरी प्रोग्राम सदस्य' : 'Home Rehab Program Member'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. BOTTOM FULL-BLEED CTA */}
      <section className="relative py-20 overflow-hidden">
        <img
          src={TEMPLATE_IMAGES.bottomCta}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-[#090909]/80" aria-hidden="true" />
        <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <h3 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-wide text-white">
            {isHi ? 'घर से रिकवरी शुरू करें' : 'START RECOVERING FROM HOME'}
          </h3>
          <p className="text-sm sm:text-base text-zinc-300">
            {isHi
              ? 'अभी अपना पहला निर्देशित सत्र शुरू करें — कोई क्रेडिट कार्ड नहीं, कोई वीडियो अपलोड नहीं।'
              : 'Begin your guided physiotherapy session in seconds — no account required in demo mode, 100% private.'}
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <button
              type="button"
              onClick={() => navigate(APP_ROUTES.AUTH)}
              className="min-h-[48px] px-8 py-3.5 bg-[#FFD31D] hover:bg-[#f5c400] text-[#090909] font-display font-bold uppercase tracking-wider text-base rounded-sm transition-colors"
            >
              {isHi ? 'शुरू करें (Let’s Get Started)' : "Let's Get Started"}
            </button>
            <button
              type="button"
              onClick={() => navigate(APP_ROUTES.TRACKING)}
              className="min-h-[48px] px-8 py-3.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white font-display font-bold uppercase tracking-wider text-base rounded-sm transition-colors"
            >
              {isHi ? 'कैमरा ट्रैकिंग खोलें' : 'Open Tracking Base'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
