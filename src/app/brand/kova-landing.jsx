"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { FiArrowRight, FiCheck, FiMinus, FiPlus } from "react-icons/fi";
import styles from "./brand.module.scss";

const FINISHES = [
  { id: "basalt", label: "Basalt Matte", body: "#262320", rim: "#4e4740", accent: "#c78659", dot: "#262320" },
  { id: "clay", label: "Chalk Clay", body: "#d9d1c3", rim: "#f2eee6", accent: "#8c5733", dot: "#d9d1c3" },
  { id: "bronze", label: "Bronze Glaze", body: "#6b472f", rim: "#a5734d", accent: "#f0d4b8", dot: "#6b472f" },
];

const CHAPTERS = [
  {
    num: "Chapter 01",
    title: "Raw high-fire stoneware, thrown without shortcuts.",
    copy: "Each carafe is slip-cast in small batches and kiln-fired at 1,240°C for a dense thermal wall that holds 93°C brew heat through every pour — calm on the counter, forgiving in the hand.",
  },
  {
    num: "Chapter 02",
    title: "Geometry tuned to laminar flow.",
    copy: "Internal 60-degree flutes prevent stalled drawdowns while keeping the outer form stripped to a quiet architectural cylinder. No gimmicks, no fragile glass necks.",
  },
  {
    num: "Chapter 03",
    title: "Designed to live with your morning for a decade.",
    copy: "Modular walnut collar, replaceable stainless filter basket, and dishwasher-safe body. Fulfilled globally across B2B specialty cafés and D2C homes via Opervia.",
  },
];

const EDITIONS = [
  {
    name: "Kova Pour-Over 01",
    price: "₹6,800",
    spec: "600 ml · High-fire stoneware",
    shape: "carafe",
  },
  {
    name: "Kova Thermal Kettle",
    price: "₹11,400",
    spec: "850 ml · Brushed steel spout",
    shape: "kettle",
  },
  {
    name: "Kova Ritual Tumbler Set",
    price: "₹4,200",
    spec: "Pair · 220 ml double-walled",
    shape: "tumbler",
  },
];

const FAQS = [
  {
    q: "How does Kova connect to Opervia?",
    a: "Opervia powers Kova’s wholesale supply chain — tracking warehouse balances, retail café orders, atomic stock reservations, and live fulfillment across hubs.",
  },
  {
    q: "Are replacement parts available?",
    a: "Yes. Walnut collars, silicone gaskets, and fine-mesh baskets are stocked as individual SKUs so a vessel never needs to be thrown away.",
  },
  {
    q: "Does this page respect reduced-motion preferences?",
    a: "Yes. All animations are wrapped in Framer Motion’s MotionConfig with reducedMotion=\"user\", plus global CSS prefers-reduced-motion safeguards.",
  },
];

function VesselArt({ body, rim, accent, shape = "carafe" }) {
  if (shape === "kettle") {
    return (
      <svg viewBox="0 0 260 220" className="w-full max-w-[260px]" aria-hidden="true">
        <ellipse cx="130" cy="192" rx="74" ry="12" fill="rgba(26,24,22,0.12)" />
        <path
          d="M72 92 C40 94, 24 128, 36 154 C46 174, 68 176, 76 168"
          fill="none"
          stroke={rim}
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M174 148 C206 138, 214 96, 232 70"
          fill="none"
          stroke={body}
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M78 78 L182 78 L194 176 C194 184 66 184 66 176 Z"
          fill={body}
        />
        <ellipse cx="130" cy="78" rx="52" ry="11" fill={rim} />
        <circle cx="130" cy="64" r="9" fill={accent} />
      </svg>
    );
  }

  if (shape === "tumbler") {
    return (
      <svg viewBox="0 0 260 220" className="w-full max-w-[260px]" aria-hidden="true">
        <ellipse cx="96" cy="186" rx="44" ry="9" fill="rgba(26,24,22,0.12)" />
        <ellipse cx="168" cy="186" rx="44" ry="9" fill="rgba(26,24,22,0.12)" />
        <path d="M58 92 L134 92 L126 178 C126 184 66 184 66 178 Z" fill={body} />
        <ellipse cx="96" cy="92" rx="38" ry="8" fill={rim} />
        <path d="M130 108 L206 108 L198 178 C198 184 138 184 138 178 Z" fill={accent} opacity="0.92" />
        <ellipse cx="168" cy="108" rx="38" ry="8" fill="#efeae0" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 260 300" className="w-full max-w-[250px]" aria-hidden="true">
      <ellipse cx="130" cy="272" rx="74" ry="13" fill="rgba(26,24,22,0.16)" />
      {/* Sculptural top dripper */}
      <path d="M74 66 L186 66 L154 136 L106 136 Z" fill={rim} />
      <ellipse cx="130" cy="66" rx="56" ry="10" fill={accent} opacity="0.88" />
      {/* Walnut collar band */}
      <rect x="94" y="136" width="72" height="18" rx="4" fill="#6b4423" />
      {/* Main stoneware carafe */}
      <path
        d="M96 154 L164 154 L192 252 C194 268 66 268 68 252 Z"
        fill={body}
      />
      {/* Highlight reflection */}
      <path
        d="M108 164 L118 164 L106 248 L96 248 Z"
        fill="#ffffff"
        opacity="0.08"
      />
    </svg>
  );
}

export default function KovaLanding() {
  const [finish, setFinish] = useState(FINISHES[0]);
  const [openFaq, setOpenFaq] = useState(0);
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const pageRef = useRef(null);
  const storyRef = useRef(null);

  const { scrollYProgress: pageProgress } = useScroll();
  const smoothProgress = useSpring(pageProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  // Strong scroll-driven narrative animation
  const { scrollYProgress: storyProgress } = useScroll({
    target: storyRef,
    offset: ["start start", "end end"],
  });

  const vesselRotate = useTransform(storyProgress, [0, 0.5, 1], [-10, 0, 12]);
  const vesselScale = useTransform(storyProgress, [0, 0.5, 1], [0.88, 1.06, 0.96]);
  const ringScale = useTransform(storyProgress, [0, 1], [0.8, 1.25]);
  const ringOpacity = useTransform(storyProgress, [0, 0.5, 1], [0.25, 0.65, 0.35]);

  return (
    <MotionConfig reducedMotion="user">
      <div ref={pageRef} className={styles.brandPage}>
        <motion.div
          className={styles.progressBar}
          style={{ scaleX: smoothProgress }}
        />

        {/* Nav */}
        <header className={styles.nav}>
          <div className={styles.navInner}>
            <Link href="/brand" className={styles.logo}>
              Kova
            </Link>
            <nav className={styles.navLinks} aria-label="Brand navigation">
              <a href="#craft">The Craft</a>
              <a href="#collection">Collection</a>
              <a href="#faq">Details</a>
            </nav>
            <Link href="/login" className={styles.navCta}>
              Opervia Suite
              <FiArrowRight size={13} />
            </Link>
          </div>
        </header>

        {/* Hero */}
        <section className={styles.hero}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          >
            <p className={styles.eyebrow}>Autumn Studio Release · Edition 04</p>
            <h1 className={styles.heroTitle}>
              Quiet objects for unhurried mornings.
            </h1>
            <p className={styles.heroCopy}>
              Architectural stoneware pour-over vessels engineered in small batches
              for thermal stillness, clean geometry, and daily permanence.
            </p>
            <div className={styles.heroActions}>
              <a href="#collection" className={styles.primaryBtn}>
                Explore Editions
                <FiArrowRight size={15} />
              </a>
              <a href="#craft" className={styles.ghostBtn}>
                Read the Craft Story
              </a>
            </div>

            <div className={styles.swatchRow} role="radiogroup" aria-label="Vessel finish">
              {FINISHES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={finish.id === item.id}
                  onClick={() => setFinish(item)}
                  className={`${styles.swatchBtn} ${
                    finish.id === item.id ? styles.swatchBtnActive : ""
                  }`}
                >
                  <span
                    className={styles.swatchDot}
                    style={{ background: item.dot }}
                  />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </motion.div>

          <motion.div
            className={styles.vesselStage}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: "easeOut", delay: 0.1 }}
          >
            <motion.div
              key={finish.id}
              initial={{ opacity: 0.4, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="w-full flex justify-center"
            >
              <VesselArt
                body={finish.body}
                rim={finish.rim}
                accent={finish.accent}
                shape="carafe"
              />
            </motion.div>
            <div className={styles.stageTag}>
              <span>{finish.label}</span>
              <span>₹6,800 · In Stock</span>
            </div>
          </motion.div>
        </section>

        {/* Scroll-Driven Narrative Section */}
        <section id="craft" ref={storyRef} className={styles.storySection}>
          <div className={styles.storyInner}>
            <div className={styles.storySticky}>
              <motion.div
                style={{ scale: ringScale, opacity: ringOpacity }}
                className="absolute w-72 h-72 rounded-full border border-[#d6986b]/50"
              />
              <motion.div
                style={{ rotate: vesselRotate, scale: vesselScale }}
                className="relative z-10 w-full flex justify-center"
              >
                <VesselArt
                  body="#2c2723"
                  rim="#a5734d"
                  accent="#d6986b"
                  shape="carafe"
                />
              </motion.div>
            </div>

            <div className={styles.storySteps}>
              {CHAPTERS.map((chapter, idx) => (
                <motion.article
                  key={chapter.num}
                  className={styles.storyStep}
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: false, amount: 0.45 }}
                  transition={{ duration: 0.55, delay: idx * 0.04 }}
                >
                  <div className={styles.stepNum}>{chapter.num}</div>
                  <h2 className={styles.stepTitle}>{chapter.title}</h2>
                  <p className={styles.stepCopy}>{chapter.copy}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* Collection Grid */}
        <section id="collection" className={styles.section}>
          <div className={styles.sectionHeader}>
            <div>
              <p className={styles.eyebrow}>Core Line</p>
              <h2 className={styles.sectionTitle}>Built for cafés & home bars.</h2>
            </div>
            <p className="text-sm text-[#655d53] max-w-sm">
              Every piece ships from regional hubs synchronized live with the
              Opervia retail operations suite.
            </p>
          </div>

          <div className={styles.productGrid}>
            {EDITIONS.map((item) => (
              <motion.article
                key={item.name}
                className={styles.productCard}
                whileHover={{ y: -6 }}
                transition={{ duration: 0.2 }}
              >
                <div className={styles.productArt}>
                  <VesselArt
                    body={finish.body}
                    rim={finish.rim}
                    accent={finish.accent}
                    shape={item.shape}
                  />
                </div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className={`${styles.serif} text-2xl font-medium`}>
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#655d53] mt-1">{item.spec}</p>
                  </div>
                  <span className="font-semibold text-sm">{item.price}</span>
                </div>
              </motion.article>
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className={styles.section} style={{ paddingTop: 24 }}>
          <div className="text-center mb-10">
            <p className={styles.eyebrow}>Good to Know</p>
            <h2 className={styles.sectionTitle}>Quiet details.</h2>
          </div>

          <div className={styles.faqList}>
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className={styles.faqItem}>
                  <button
                    type="button"
                    className={styles.faqBtn}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                  >
                    <span>{item.q}</span>
                    {isOpen ? <FiMinus size={16} /> : <FiPlus size={16} />}
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <p className={styles.faqBody}>{item.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <div className="max-w-sm space-y-3">
              <div className="text-xl tracking-[0.26em] uppercase font-semibold text-[#f4f0e8]">
                Kova
              </div>
              <p className="text-sm leading-relaxed">
                Small-batch coffee ritual objects crafted for permanence.
                Wholesale operations powered by Opervia.
              </p>
            </div>

            <div className="w-full max-w-sm space-y-3">
              <p className="text-xs uppercase tracking-[0.18em] text-[#d6986b]">
                Studio Dispatches
              </p>
              {subscribed ? (
                <div className="flex items-center gap-2 text-sm text-emerald-300">
                  <FiCheck size={16} />
                  <span>You’re on the list for Edition 05.</span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (email.trim()) setSubscribed(true);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="email"
                    required
                    placeholder="you@studio.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="flex-1 rounded-full bg-white/10 border border-white/20 px-4 py-2 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#d6986b]"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-[#d6986b] text-[#161412] px-5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer hover:bg-[#e2ab83] transition-colors"
                  >
                    Join
                  </button>
                </form>
              )}
            </div>
          </div>
          <div className={styles.footerMeta}>
            <span>© 2027 Kova Studio (Fictional D2C Brand Demo)</span>
            <Link href="/login" className="hover:text-white transition-colors">
              Sign in to Opervia Suite →
            </Link>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
