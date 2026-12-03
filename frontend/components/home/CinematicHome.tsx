"use client";

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, ArrowUpRight, Bike, Car, ChevronDown,
  Flag, Footprints, Gift, Map, MapPin, Play, Route, Users,
} from 'lucide-react';
import HomeVideo from '@/components/HomeVideo';
import styles from './CinematicHome.module.css';

const shortcuts = [
  { href: '/mapa', title: 'Explora el mapa', hint: 'Consulta incidentes de Ica y filtra por tipo y año.', icon: Map },
  { href: '#recorridos', title: 'Prepara tu ruta', hint: 'Compara tiempos, distancias y riesgo registrado.', icon: Route },
  { href: '/ranking', title: 'Conoce la comunidad', hint: 'Mira los aportes de quienes reportan en tu ciudad.', icon: Users },
];

function DeferredFilm() {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!host.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setReady(true);
        observer.disconnect();
      }
    });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={host} className={styles.filmFrame}>
      {ready ? <HomeVideo /> : (
        <button className={styles.filmPlaceholder} type="button" onClick={() => setReady(true)}>
          <Image src="/civigo-spot-poster.jpg" alt="" fill sizes="(max-width: 800px) 100vw, 58vw" />
          <span><Play size={18} aria-hidden /> Reproducir presentación</span>
        </button>
      )}
    </div>
  );
}

export default function CinematicHome() {
  return (
    <div className={styles.landing}>
      <section id="inicio" className={styles.hero} aria-labelledby="home-title">
        <div className={styles.heroCopy}>
          <span className={styles.locality}><MapPin size={16} aria-hidden /> Provincia de Ica</span>
          <h1 id="home-title">Muévete por Ica <em>con más información.</em></h1>
          <p>Revisa lo que pasa cerca, elige tu recorrido y comparte los incidentes que encuentres en el camino.</p>
          <div className={styles.heroActions}>
            <Link className={styles.primary} href="/mapa" data-home-action="hero_map"><Map size={18} aria-hidden /> Explorar el mapa</Link>
            <Link className={styles.heroLink} href="/reportar" data-home-action="feature_3"><Flag size={17} aria-hidden /> Reportar incidente</Link>
          </div>
        </div>
        <div className={styles.heroPhoto}>
          <Image src="/home/ica-huacachina.webp" alt="La laguna de Huacachina entre las dunas de Ica" fill sizes="(max-width: 850px) 100vw, 45vw" preload unoptimized />
          <Link className={styles.photoLocation} href="/mapa?lugar=huacachina">
            <MapPin size={16} aria-hidden /> Laguna de Huacachina <ArrowUpRight size={14} aria-hidden />
          </Link>
        </div>
      </section>

      <nav id="experiencia" className={styles.shortcuts} aria-label="Acciones de CiviGo">
        {shortcuts.map(({ href, title, hint, icon: Icon }, index) => (
          <Link href={href} key={href} data-home-action={`feature_${index}`}>
            <span className={styles.iconTile}><Icon size={22} strokeWidth={1.7} aria-hidden /></span>
            <span><strong>{title}</strong><small>{hint}</small></span>
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        ))}
      </nav>

      <section id="recorridos" className={styles.routes} aria-labelledby="routes-title">
        <div className={styles.routesCopy}>
          <h2 id="routes-title">¿A dónde vamos?</h2>
          <p>Abre el asistente del mapa y busca tu destino. Inicia sesión para consultar alternativas de recorrido.</p>
          <Link href="/mapa" className={styles.primary}>Abrir el mapa <ArrowRight size={17} aria-hidden /></Link>
        </div>
        <div className={styles.modes}>
          <span><Footprints size={27} aria-hidden />A pie</span>
          <span><Bike size={27} aria-hidden />Bicicleta</span>
          <span><Car size={27} aria-hidden />Auto</span>
        </div>
      </section>

      <section className={styles.film} aria-label="Conoce CiviGo">
        <div className={styles.filmIntro}>
          <span className={styles.kicker}><Play size={15} aria-hidden /> Video · 30 segundos</span>
          <h2>CiviGo en <em>movimiento.</em></h2>
          <p>Así se ve un recorrido desde que consultas el mapa hasta que compartes lo que encuentras en el camino.</p>
        </div>
        <DeferredFilm />
      </section>

      <section className={styles.community} aria-labelledby="community-title">
        <div className={styles.communityPhoto}>
          <Image src="/home/ica-plaza.webp" alt="Jardines y fuente de la Plaza de Armas de Ica" fill sizes="(max-width: 700px) 100vw, 40vw" />
          <span><MapPin size={15} aria-hidden /> Plaza de Armas de Ica</span>
        </div>
        <div className={styles.communityCopy}>
          <h2 id="community-title">Ica en <em>comunidad.</em></h2>
          <p>Un reporte bien ubicado ayuda a quien pasa después. Desde tu cuenta puedes compartir lo que ves y seguir la revisión de tus aportes.</p>
          <Link href="/registro" className={styles.inlineLink}>Crear mi cuenta <ArrowRight size={17} aria-hidden /></Link>
          <div className={styles.communityLinks}>
            <Link href="/mis-reportes"><Flag size={18} aria-hidden /> Mis reportes <ArrowUpRight size={16} aria-hidden /></Link>
            <Link href="/recompensas"><Gift size={18} aria-hidden /> Puntos y recompensas <ArrowUpRight size={16} aria-hidden /></Link>
          </div>
        </div>
      </section>

      <section className={styles.faq} aria-labelledby="faq-title">
        <h2 id="faq-title">Preguntas frecuentes</h2>
        <div>
          <details><summary>¿Qué puedo ver en el mapa?<ChevronDown size={17} aria-hidden /></summary><p>Abre los incidentes y lugares de Ica. En Capas y filtros puedes elegir los tipos de incidente y los años que quieres consultar.</p></details>
          <details><summary>¿Cómo envío un reporte?<ChevronDown size={17} aria-hidden /></summary><p>Ingresa con tu cuenta y verifica tu correo. En Reportar incidente, elige el tipo, describe lo ocurrido y confirma el punto en el mapa.</p></details>
          <details><summary>¿Cómo se compara el riesgo de las rutas?<ChevronDown size={17} aria-hidden /></summary><p>CiviGo compara los incidentes registrados en los recorridos disponibles. Puede haber hechos sin reportar, incluso en un tramo que aparece con poco riesgo.</p></details>
        </div>
      </section>

      <footer className={styles.footer}>
        <a href="#inicio" className={styles.backTop}><ArrowDown size={15} aria-hidden /> Volver al inicio</a>
        <Link href="/mapa" data-home-action="closing_map">Mapa</Link>
        <Link href="/contactanos">Contáctanos</Link>
        <Link href="/privacidad">Privacidad</Link>
        <details className={styles.credits}>
          <summary>Créditos visuales</summary>
          <p>Fotos recortadas y convertidas a WebP. Huacachina por <a href="https://commons.wikimedia.org/wiki/File:Overview_of_Huacachina.jpg">Havardtl</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). Plaza de Armas por <a href="https://commons.wikimedia.org/wiki/File:Plaza_de_armas_de_Ica.jpg">Txolo</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).</p>
        </details>
      </footer>
    </div>
  );
}
