"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { FiArrowRight, FiCheck, FiHeart, FiMinus, FiPlus } from "react-icons/fi";
import styles from "./brand.module.scss";

const SILK_EASE = [0.22, 1, 0.36, 1];
const SMOOTH_SPRING = { stiffness: 90, damping: 24, mass: 0.42 };

const FINISHES = [
  { id: "obsidian", label: "Obsidian", dot: "#1f1f22", filter: "brightness(1) contrast(1.04) saturate(1)" },
  { id: "titanium", label: "Titanium", dot: "#6f7378", filter: "brightness(1.08) contrast(1.02) saturate(0.55)" },
  { id: "bronze", label: "Warm Bronze", dot: "#c89b6e", filter: "brightness(1.02) sepia(0.24) saturate(1.22)" },
];

const CHAPTERS = [
  {
    num: "01",
    label: "Form & Mass",
    title: "Sculpted in dark stoneware. Still on the counter.",
    copy: "Slip-cast in small studio runs and kiln-fired at 1,240°C. Its dense matte wall absorbs harsh morning glare while locking brew heat at 93°C through the final pour.",
    img: "/brand/kova-hero.jpg",
    alt: "KOVA matte black pour-over carafe in low-key obsidian studio lighting",
  },
  {
    num: "02",
    label: "Exploded Anatomy",
    title: "Four machined components. Zero throwaway parts.",
    copy: "A brushed titanium lid with bronze finial, laser-etched stainless micro-filter, turned American walnut thermal collar, and thick double-wall stoneware carafe — built to be repaired, not replaced.",
    img: "/brand/kova-exploded.jpg",
    alt: "Exploded view of KOVA pour-over carafe precision components",
  },
  {
    num: "03",
    label: "Evening Pour",
    title: "Laminar geometry, warmed by sunset stillness.",
    copy: "Internal 60-degree flutes guide an unbroken ribbon of water from kettle to cup. Quiet acoustics, balanced heft, and warm amber reflections as the day slows down.",
    img: "/brand/kova-sunset-pour.jpg",
    alt: "Hot coffee pouring from matte black gooseneck kettle in warm sunset rim light",
  },
];

const ANATOMY_PARTS = [
  { num: "01", title: "Brushed Titanium Lid", desc: "Machined seal with warm bronze finial keeps brew aromatics trapped while resting." },
  { num: "02", title: "180 μm Micro-Filter Cone", desc: "Dual-layer laser-etched stainless steel preserves delicate oils with zero paper waste." },
  { num: "03", title: "American Walnut Collar", desc: "Hand-oiled solid hardwood sleeve stays cool to the touch during high-temp pours." },
  { num: "04", title: "Double-Wall Stoneware Base", desc: "2.4 mm kiln-fired matte body balances center of gravity and stabilizes 93°C heat." },
];

const PILLARS = [
  { tag: "Materiality", title: "Small-batch fired.", copy: "Every batch is glazed, checked for thermal wall variance, and numbered underneath the basalt foot before leaving the kiln." },
  { tag: "Longevity", title: "Serviceable for life.", copy: "Every collar, gasket, finial, and micro-filter is stocked as an individual spare SKU — nothing is sealed shut or meant for landfill." },
  { tag: "Distribution", title: "Studio to café hub.", copy: "Built to serve both home mornings and high-volume specialty cafés, synchronized across regional hubs by Opervia." },
];

const EDITIONS = [
  {
    id: "carafe",
    name: "Kova Pour-Over 01",
    spec: "600 ml · Double-wall stoneware & walnut collar",
    price: "₹6,800",
    img: "/brand/kova-hero.jpg",
    alt: "Kova Pour-Over 01 matte black stoneware carafe",
    layout: "wide",
  },
  {
    id: "kettle",
    name: "Kova Precision Kettle",
    spec: "850 ml · Variable PID gooseneck spout",
    price: "₹11,400",
    img: "/brand/kova-kettle.jpg",
    alt: "Kova Precision Kettle on dark graphite concrete",
    layout: "narrow",
  },
  {
    id: "tumblers",
    name: "Kova Ritual Tumbler Pair",
    spec: "220 ml × 2 · Obsidian ceramic & smoked titanium",
    price: "₹4,200",
    img: "/brand/kova-tumblers.jpg",
    alt: "Pair of Kova minimalist obsidian and titanium tumblers",
    layout: "full",
  },
];

const FAQS = [
  {
    q: "How does KOVA connect to the Opervia suite?",
    a: "KOVA is the standalone public D2C showcase page inside the Opervia project. Inside the authenticated suite (/suite, /inventory, /orders, /assistant), B2B companies manage live multi-warehouse stock, atomic order reservations, fulfillment workflows, and AI insights.",
  },
  {
    q: "Are replacement collars and micro-filters stocked separately?",
    a: "Yes. Every component shown in the exploded view — titanium lid, micro-filter cone, walnut collar, and carafe base — is engineered for disassembly and lifelong service.",
  },
  {
    q: "Does this page respect reduced-motion preferences?",
    a: "Yes. All parallax, scroll camera, magnetic pull, and micro-interactions are wrapped in Framer Motion's MotionConfig with reducedMotion=\"user\", alongside global CSS prefers-reduced-motion rules.",
  },
];

function MagneticLink({ href, className, children }) {
  const ref = useRef(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 220, damping: 22, mass: 0.4 });
  const sy = useSpring(y, { stiffness: 220, damping: 22, mass: 0.4 });

  function onMove(e) {
    if (!ref.current) return;
    if (window.matchMedia && !window.matchMedia("(pointer: fine)").matches) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((e.clientX - (rect.left + rect.width / 2)) * 0.2);
    y.set((e.clientY - (rect.top + rect.height / 2)) * 0.26);
  }

  function onLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.a
      ref={ref}
      href={href}
      style={{ x: sx, y: sy }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={className}
    >
      {children}
    </motion.a>
  );
}

function LiquidHeartButton({ active, onToggle, label }) {
  const [burstKey, setBurstKey] = useState(0);

  function handleClick() {
    if (!active) setBurstKey((k) => k + 1);
    onToggle();
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={styles.heartBtn}
      aria-label={active ? `Remove ${label} from saved` : `Save ${label}`}
      aria-pressed={active}
    >
      <AnimatePresence>
        {burstKey > 0 && active && (
          <motion.span
            key={burstKey}
            className={styles.heartRing}
            initial={{ scale: 0.7, opacity: 0.9 }}
            animate={{ scale: 1.6, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: SILK_EASE }}
          />
        )}
      </AnimatePresence>
      <motion.span
        animate={active ? { scale: [1, 1.32, 0.92, 1] } : { scale: 1 }}
        transition={{ duration: 0.38, ease: SILK_EASE }}
        className="flex items-center justify-center"
      >
        <FiHeart
          size={17}
          fill={active ? "#c89b6e" : "transparent"}
          color={active ? "#c89b6e" : "#f5f3ef"}
        />
      </motion.span>
    </button>
  );
}

export default function KovaLanding() {
  const [scrolled, setScrolled] = useState(false);
  const [finish, setFinish] = useState(FINISHES[0]);
  const [savedIds, setSavedIds] = useState({});
  const [openFaq, setOpenFaq] = useState(0);
  const [email, setEmail] = useState("");
  const [submitState, setSubmitState] = useState("idle");
  const [activeChapter, setActiveChapter] = useState(0);

  const heroRef = useRef(null);
  const cameraRef = useRef(null);
  const closingRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Global silky progress bar
  const { scrollYProgress: pageProgress } = useScroll();
  const smoothProgress = useSpring(pageProgress, {
    stiffness: 120,
    damping: 26,
    restDelta: 0.001,
  });

  // Hero GPU-only smooth parallax + Type in the Scene (no expensive scroll blur!)
  const { scrollYProgress: rawHeroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroScroll = useSpring(rawHeroScroll, SMOOTH_SPRING);
  const heroScale = useTransform(heroScroll, [0, 1], [1, 1.1]);
  const heroOpacity = useTransform(heroScroll, [0, 1], [1, 0.35]);
  const sceneWordX = useTransform(heroScroll, [0, 1], ["0%", "-12%"]);
  const heroTextY = useTransform(heroScroll, [0, 1], ["0%", "22%"]);
  const heroTextOpacity = useTransform(heroScroll, [0, 0.7], [1, 0]);

  // 3-Act Pinned Scroll Camera — spring-damped for velvet continuous interpolation
  const { scrollYProgress: rawCam } = useScroll({
    target: cameraRef,
    offset: ["start start", "end end"],
  });
  const cam = useSpring(rawCam, SMOOTH_SPRING);

  useEffect(() => {
    return cam.on("change", (v) => {
      if (v < 0.34) setActiveChapter(0);
      else if (v < 0.68) setActiveChapter(1);
      else setActiveChapter(2);
    });
  }, [cam]);

  // Continuous photo crossfades + gentle camera dolly
  const act1Opacity = useTransform(cam, [0, 0.25, 0.42], [1, 1, 0]);
  const act1Scale = useTransform(cam, [0, 0.42], [1, 1.07]);

  const act2Opacity = useTransform(cam, [0.24, 0.38, 0.6, 0.74], [0, 1, 1, 0]);
  const act2Scale = useTransform(cam, [0.24, 0.5, 0.74], [0.95, 1.02, 1.06]);

  const act3Opacity = useTransform(cam, [0.6, 0.76, 1], [0, 1, 1]);
  const act3Scale = useTransform(cam, [0.6, 1], [1.06, 1]);

  // Continuous text block crossfades (zero jarring AnimatePresence wait pops!)
  const txt1Opacity = useTransform(cam, [0, 0.24, 0.35], [1, 1, 0]);
  const txt1Y = useTransform(cam, [0, 0.35], [0, -28]);

  const txt2Opacity = useTransform(cam, [0.28, 0.39, 0.6, 0.71], [0, 1, 1, 0]);
  const txt2Y = useTransform(cam, [0.28, 0.39, 0.6, 0.71], [28, 0, 0, -28]);

  const txt3Opacity = useTransform(cam, [0.64, 0.76, 1], [0, 1, 1]);
  const txt3Y = useTransform(cam, [0.64, 0.76, 1], [28, 0, 0]);

  const textTransforms = [
    { opacity: txt1Opacity, y: txt1Y },
    { opacity: txt2Opacity, y: txt2Y },
    { opacity: txt3Opacity, y: txt3Y },
  ];

  // Sunset Scroll smooth ambient warmth shift
  const sunsetBg = useTransform(
    cam,
    [0, 0.45, 0.78, 1],
    ["#060607", "#090808", "#1d1108", "#0d0907"]
  );

  // Closing band smooth parallax
  const { scrollYProgress: rawClosing } = useScroll({
    target: closingRef,
    offset: ["start end", "end start"],
  });
  const closingScroll = useSpring(rawClosing, SMOOTH_SPRING);
  const closingScale = useTransform(closingScroll, [0, 1], [1.1, 1]);

  function toggleSave(id) {
    setSavedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleDispatchSubmit(e) {
    e.preventDefault();
    if (!email.trim() || submitState !== "idle") return;
    setSubmitState("loading");
    setTimeout(() => setSubmitState("done"), 950);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.kova}>
        <div className={styles.grain} aria-hidden="true" />
        <motion.div className={styles.progressLine} style={{ scaleX: smoothProgress }} />

        {/* Floating Minimal Nav */}
        <header className={`${styles.nav} ${scrolled ? styles.navScrolled : ""}`}>
          <div className={styles.navInner}>
            <Link href="/brand" className={styles.logo}>
              Kova
            </Link>
            <nav className={styles.navLinks} aria-label="KOVA navigation">
              <a href="#story">Camera</a>
              <a href="#anatomy">Engineering</a>
              <a href="#editions">Editions</a>
              <a href="#details">Details</a>
            </nav>
            <Link href="/login" className={styles.navCta}>
              Opervia Suite
              <FiArrowRight size={12} />
            </Link>
          </div>
        </header>

        {/* 1. Full-Bleed Low-Key Hero */}
        <section ref={heroRef} className={styles.hero}>
          <motion.div
            className={styles.heroMedia}
            style={{ scale: heroScale, opacity: heroOpacity }}
          >
            <Image
              src="/brand/kova-hero.jpg"
              alt="KOVA matte black architectural pour-over carafe in low-key obsidian lighting"
              fill
              priority
              sizes="100vw"
              className={styles.heroImg}
            />
          </motion.div>

          <div className={styles.heroVignette} aria-hidden="true" />

          <motion.div
            className={styles.sceneWord}
            style={{ x: sceneWordX }}
            aria-hidden="true"
          >
            KOVA
          </motion.div>

          <motion.div
            className={styles.heroInner}
            style={{ y: heroTextY, opacity: heroTextOpacity }}
          >
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.85, ease: SILK_EASE }}
            >
              <div className={styles.eyebrow}>Edition 04 · Architectural Coffeeware</div>
              <h1 className={styles.heroTitle}>
                Engineered for quiet mornings.
              </h1>
              <p className={styles.heroCopy}>
                High-fire obsidian stoneware, brushed titanium, and American
                walnut — pared back to pure thermal stillness and laminar flow.
              </p>
              <div className={styles.heroActions}>
                <MagneticLink href="#editions" className={styles.magneticBtn}>
                  Explore Editions
                  <FiArrowRight size={14} />
                </MagneticLink>
                <a href="#story" className={styles.ghostBtn}>
                  Scroll Story
                </a>
              </div>
            </motion.div>

            <motion.div
              className={styles.heroMetaCol}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.85, delay: 0.14, ease: SILK_EASE }}
            >
              <div className={styles.heroStat}>
                <span className={styles.heroStatValue}>1,240°C</span>
                <span className={styles.heroStatLabel}>Kiln-fired stoneware</span>
              </div>
              <div className={styles.heroStat}>
                <span className={styles.heroStatValue}>60°</span>
                <span className={styles.heroStatLabel}>Laminar flute angle</span>
              </div>
              <div className={styles.heroStat}>
                <span className={styles.heroStatValue}>04 Parts</span>
                <span className={styles.heroStatLabel}>Fully serviceable</span>
              </div>
            </motion.div>
          </motion.div>
        </section>

        {/* 2. Brand Manifesto Strip */}
        <section className={styles.manifesto}>
          <motion.div
            initial={{ opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.85, ease: SILK_EASE }}
          >
            <div className={styles.eyebrow} style={{ justifyContent: "center", marginBottom: 24 }}>
              Philosophy
            </div>
            <p className={styles.manifestoQuote}>
              Most objects compete for attention. We removed everything that did not
              serve <span className={styles.manifestoEm}>heat</span>,{" "}
              <span className={styles.manifestoEm}>weight</span>, and{" "}
              <span className={styles.manifestoEm}>silence</span>.
            </p>
          </motion.div>
        </section>

        {/* 3. Pinned 3-Act Scroll Camera + Exploded View + Sunset Scroll */}
        <section id="story" ref={cameraRef} className={styles.cameraOuter}>
          <motion.div
            className={styles.cameraSticky}
            style={{ backgroundColor: sunsetBg }}
          >
            <div className={styles.cameraBackdrop} aria-hidden="true">
              <motion.div
                className={styles.cameraLayer}
                style={{ opacity: act1Opacity, scale: act1Scale }}
              >
                <Image
                  src="/brand/kova-hero.jpg"
                  alt=""
                  fill
                  sizes="100vw"
                  className={styles.heroImg}
                />
              </motion.div>
              <motion.div
                className={styles.cameraLayer}
                style={{ opacity: act2Opacity, scale: act2Scale }}
              >
                <Image
                  src="/brand/kova-exploded.jpg"
                  alt=""
                  fill
                  sizes="100vw"
                  style={{ objectFit: "contain", objectPosition: "72% center" }}
                />
              </motion.div>
              <motion.div
                className={styles.cameraLayer}
                style={{ opacity: act3Opacity, scale: act3Scale }}
              >
                <Image
                  src="/brand/kova-sunset-pour.jpg"
                  alt=""
                  fill
                  sizes="100vw"
                  style={{ objectFit: "cover", objectPosition: "center" }}
                />
              </motion.div>
            </div>

            <div className={styles.cameraOverlay} aria-hidden="true" />

            <div className={styles.cameraContent}>
              <div>
                <div className={styles.chapterRail}>
                  <span className={styles.chapterActiveNum}>
                    {CHAPTERS[activeChapter].num}
                  </span>
                  <div className={styles.chapterTrack}>
                    <motion.div
                      className={styles.chapterFill}
                      style={{ scaleX: cam }}
                    />
                  </div>
                  <span>03</span>
                  <span>·</span>
                  <span>{CHAPTERS[activeChapter].label}</span>
                </div>

                <div className={styles.chapterTextSlot}>
                  {CHAPTERS.map((ch, i) => (
                    <motion.div
                      key={ch.num}
                      className={styles.chapterBlock}
                      style={textTransforms[i]}
                      aria-hidden={activeChapter !== i}
                    >
                      <h2 className={styles.chapterTitle}>{ch.title}</h2>
                      <p className={styles.chapterCopy}>{ch.copy}</p>
                    </motion.div>
                  ))}
                </div>
              </div>
              <div />
            </div>
          </motion.div>

          {/* Clean mobile stack */}
          <div className={styles.mobileChapters}>
            {CHAPTERS.map((ch) => (
              <motion.article
                key={ch.num}
                className={styles.mobileChapterCard}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.65, ease: SILK_EASE }}
              >
                <div className={styles.mobileChapterMedia}>
                  <Image
                    src={ch.img}
                    alt={ch.alt}
                    fill
                    sizes="100vw"
                    style={{ objectFit: ch.num === "02" ? "contain" : "cover", background: "#060607" }}
                  />
                </div>
                <div className={styles.chapterRail} style={{ marginBottom: 0 }}>
                  <span className={styles.chapterActiveNum}>{ch.num}</span>
                  <span>{ch.label}</span>
                </div>
                <h2 className={styles.chapterTitle} style={{ fontSize: "2.2rem" }}>
                  {ch.title}
                </h2>
                <p className={styles.chapterCopy}>{ch.copy}</p>
              </motion.article>
            ))}
          </div>
        </section>

        {/* 4. Precision Engineering Split */}
        <section id="anatomy" className={styles.section}>
          <div className={styles.engGrid}>
            <motion.div
              className={styles.engMedia}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.75, ease: SILK_EASE }}
            >
              <Image
                src="/brand/kova-exploded.jpg"
                alt="Disassembled anatomy of KOVA pour-over vessel"
                fill
                sizes="(max-width: 900px) 100vw, 48vw"
                style={{ objectFit: "contain", padding: "12px" }}
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.75, delay: 0.08, ease: SILK_EASE }}
            >
              <div className={styles.eyebrow}>Precision Anatomy</div>
              <h2 className={styles.sectionTitle} style={{ marginBottom: 32 }}>
                Engineered down to the last millimeter.
              </h2>
              <div className={styles.partList}>
                {ANATOMY_PARTS.map((part) => (
                  <div key={part.num} className={styles.partRow}>
                    <span className={styles.partNum}>{part.num}</span>
                    <div>
                      <div className={styles.partTitle}>{part.title}</div>
                      <div className={styles.partDesc}>{part.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        {/* 5. Asymmetric Editorial Editions + Tab Pill Glide + Liquid Heart */}
        <section id="editions" className={styles.section} style={{ paddingTop: 40 }}>
          <div className={styles.sectionTop}>
            <div>
              <div className={styles.eyebrow}>Signature Line</div>
              <h2 className={styles.sectionTitle}>Objects built to outlast trends.</h2>
            </div>

            <div className={styles.pillGroup} role="tablist" aria-label="Surface finish">
              {FINISHES.map((item) => {
                const active = finish.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFinish(item)}
                    className={`${styles.pillBtn} ${active ? styles.pillBtnActive : ""}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="kovaFinishPill"
                        className={styles.pillGlide}
                        transition={{ type: "spring", stiffness: 360, damping: 32 }}
                      />
                    )}
                    <span
                      className={styles.pillDot}
                      style={{ backgroundColor: item.dot }}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.bentoGrid}>
            {EDITIONS.map((item, idx) => {
              const colClass =
                item.layout === "wide"
                  ? styles.cardWide
                  : item.layout === "narrow"
                  ? styles.cardNarrow
                  : styles.cardFull;
              const mediaClass =
                item.layout === "full"
                  ? `${styles.editionMedia} ${styles.editionMediaWide}`
                  : item.layout === "narrow"
                  ? `${styles.editionMedia} ${styles.editionMediaTall}`
                  : styles.editionMedia;

              return (
                <motion.article
                  key={item.id}
                  className={`${styles.editionCard} ${colClass}`}
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.7, delay: idx * 0.06, ease: SILK_EASE }}
                >
                  <LiquidHeartButton
                    active={Boolean(savedIds[item.id])}
                    onToggle={() => toggleSave(item.id)}
                    label={item.name}
                  />
                  <div className={mediaClass}>
                    <Image
                      src={item.img}
                      alt={item.alt}
                      fill
                      sizes={item.layout === "full" ? "100vw" : "(max-width: 900px) 100vw, 58vw"}
                      className={styles.editionImg}
                      style={{ filter: finish.filter }}
                    />
                  </div>
                  <div className={styles.editionInfo}>
                    <div>
                      <h3 className={styles.editionName}>{item.name}</h3>
                      <div className={styles.editionSpec}>
                        {item.spec} · {finish.label}
                      </div>
                    </div>
                    <span className={styles.editionPrice}>{item.price}</span>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* 6. Specs Strip */}
        <section className={styles.specsStrip} aria-label="Technical specifications">
          <div className={styles.specsInner}>
            <div className={styles.specBlock}>
              <span className={styles.specValue}>2.4 mm</span>
              <span className={styles.specLabel}>Thermal ceramic wall</span>
            </div>
            <div className={styles.specBlock}>
              <span className={styles.specValue}>180 μm</span>
              <span className={styles.specLabel}>Laser-etched mesh</span>
            </div>
            <div className={styles.specBlock}>
              <span className={styles.specValue}>10 yr</span>
              <span className={styles.specLabel}>Structural guarantee</span>
            </div>
            <div className={styles.specBlock}>
              <span className={styles.specValue}>04 Hubs</span>
              <span className={styles.specLabel}>Ready to fulfill</span>
            </div>
          </div>
        </section>

        {/* 7. 3 Atelier Pillars */}
        <section className={styles.pillars} aria-label="Atelier principles">
          <div className={styles.pillarsInner}>
            {PILLARS.map((pillar, idx) => (
              <motion.article
                key={pillar.tag}
                className={styles.pillarItem}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.65, delay: idx * 0.08, ease: SILK_EASE }}
              >
                <span className={styles.pillarTag}>{pillar.tag}</span>
                <h3 className={styles.pillarTitle}>{pillar.title}</h3>
                <p className={styles.pillarCopy}>{pillar.copy}</p>
              </motion.article>
            ))}
          </div>
        </section>

        {/* 8. Details / FAQ */}
        <section id="details" className={styles.section}>
          <div className="text-center mb-12">
            <div className={styles.eyebrow} style={{ justifyContent: "center" }}>
              Quiet Details
            </div>
            <h2 className={styles.sectionTitle}>Built for daily permanence.</h2>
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
                        transition={{ duration: 0.28, ease: SILK_EASE }}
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

        {/* 9. Full-Bleed Atmospheric Closing Band */}
        <section ref={closingRef} className={styles.closingBand}>
          <motion.div
            className={styles.closingMedia}
            style={{ scale: closingScale }}
          >
            <Image
              src="/brand/kova-sunset-pour.jpg"
              alt="Golden rim-lit coffee pour closing frame"
              fill
              sizes="100vw"
              style={{ objectFit: "cover" }}
            />
          </motion.div>
          <div className={styles.closingOverlay} aria-hidden="true" />
          <motion.div
            className={styles.closingContent}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.85, ease: SILK_EASE }}
          >
            <div className={styles.eyebrow} style={{ justifyContent: "center" }}>
              KOVA Studio · Edition 04
            </div>
            <h2 className={styles.closingTitle}>Built once. Poured daily.</h2>
            <p className="text-sm text-[#c6c1b9] max-w-md leading-relaxed">
              Explore the complete retail operations suite powering wholesale
              warehouses, atomic order reservations, and live fulfillment behind Opervia.
            </p>
            <div className={styles.heroActions} style={{ justifyContent: "center" }}>
              <MagneticLink href="#editions" className={styles.magneticBtn}>
                View Collection
                <FiArrowRight size={14} />
              </MagneticLink>
              <Link href="/login" className={styles.ghostBtn}>
                Open Opervia Suite
              </Link>
            </div>
          </motion.div>
        </section>

        {/* 10. Footer with Button-to-Progress Dispatch Signup */}
        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <div className="space-y-4 max-w-sm">
              <div className={styles.logo} style={{ fontSize: "1.2rem" }}>
                Kova
              </div>
              <p className="text-sm text-[#8c8984] leading-relaxed">
                Small-batch architectural coffeeware designed for tactile calm.
                Public brand showcase within the Opervia retail operations suite.
              </p>
            </div>

            <div className="space-y-4 w-full max-w-[420px]">
              <div className="text-[11px] uppercase tracking-[0.22em] text-[#c89b6e]">
                Private Studio Dispatches
              </div>
              <form onSubmit={handleDispatchSubmit} className={styles.dispatchForm}>
                <input
                  type="email"
                  required
                  disabled={submitState !== "idle"}
                  placeholder="you@studio.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={styles.dispatchInput}
                />
                <button
                  type="submit"
                  disabled={submitState !== "idle"}
                  className={`${styles.progressSubmitBtn} ${
                    submitState === "done" ? styles.progressSubmitDone : ""
                  }`}
                >
                  {submitState === "loading" && (
                    <motion.span
                      className={styles.btnSweep}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.9, ease: "easeInOut" }}
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {submitState === "idle" && "Request"}
                    {submitState === "loading" && "Saving…"}
                    {submitState === "done" && (
                      <>
                        <FiCheck size={14} /> Joined
                      </>
                    )}
                  </span>
                </button>
              </form>
            </div>
          </div>

          <div className={styles.footerMeta}>
            <span>© 2027 KOVA Studio · Fictional D2C Brand Showcase</span>
            <Link href="/login" className="hover:text-[#f5f3ef] transition-colors">
              Sign in to Opervia Suite →
            </Link>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
