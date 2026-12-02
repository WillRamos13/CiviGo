"use client";

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, ArrowUpRight, Box, ChevronDown, Compass,
  Flag, Gift, Map, MapPin, Play, Route, Users,
} from 'lucide-react';
import HomeVideo from '@/components/HomeVideo';
import { CITY_LANDMARKS } from '@/lib/city-scene';
import CinematicCity from './CinematicCity';
import styles from './CinematicHome.module.css';

const shortcuts = [
  { href: '#recorridos', title: 'Preparar una ruta', hint: 'A pie, en bicicleta o en auto', icon: Route },
  { href: '/reportar', title: 'Reportar un incidente', hint: 'Comparte qué pasó y dónde', icon: Flag },
  { href: '/ranking', title: 'Ver la comunidad', hint: 'Conoce los aportes de Ica', icon: Users },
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
    }, { rootMargin: '120px' });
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

function RoutePicker() {
  return (
    <form action="/mapa" method="get" className={styles.routePicker}>
      <label htmlFor="home-destination">Destino en Ica</label>
      <div className={styles.selectField}>
        <MapPin size={19} aria-hidden />
        <select id="home-destination" name="lugar" defaultValue="plaza">
          {CITY_LANDMARKS.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
        </select>
        <ChevronDown size={17} aria-hidden />
      </div>
      <input type="hidden" name="recorrido" value="1" />
      <button className={styles.primary} type="submit">Preparar recorrido <ArrowRight size={17} aria-hidden /></button>
    </form>
  );
}

export default function CinematicHome() {
  return (
    <div className={styles.landing}>
      <section id="inicio" className={styles.hero} aria-labelledby="home-title">
        <div className={styles.heroPhoto}>
          <Image src="/home/ica-huacachina.webp" alt="La laguna de Huacachina entre las dunas de Ica" fill sizes="(max-width: 850px) 100vw, 68vw" preload unoptimized />
        </div>
        <div className={styles.heroCopy}>
          <span className={styles.locality}><MapPin size={16} aria-hidden /> Provincia de Ica, Perú</span>
          <h1 id="home-title">Ica, antes<br /><em>de salir.</em></h1>
          <p>Consulta los reportes de tu zona y compara caminos para llegar a tu destino.</p>
          <div className={styles.heroActions}>
            <Link className={styles.primary} href="/mapa" data-home-action="hero_map"><Map size={18} aria-hidden /> Explorar el mapa</Link>
            <a className={styles.heroLink} href="#nuestra-ciudad"><Box size={17} aria-hidden /> Ver Ica en 3D</a>
          </div>
        </div>
        <a className={styles.photoLocation} href="/mapa?lugar=huacachina">
          <MapPin size={16} aria-hidden /> Laguna de Huacachina <ArrowUpRight size={14} aria-hidden />
        </a>
      </section>

      <nav id="experiencia" className={styles.shortcuts} aria-label="Acciones de CiviGo">
        {shortcuts.map(({ href, title, hint, icon: Icon }) => (
          <Link href={href} key={href}>
            <span className={styles.iconTile}><Icon size={22} strokeWidth={1.7} aria-hidden /></span>
            <span><strong>{title}</strong><small>{hint}</small></span>
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        ))}
      </nav>

      <section id="nuestra-ciudad" className={styles.atlas} aria-labelledby="atlas-title">
        <header className={styles.sectionHeading}>
          <div>
            <span className={styles.kicker}><Compass size={16} aria-hidden /> Atlas de Ica</span>
            <h2 id="atlas-title">La ciudad <em>en 3D.</em></h2>
          </div>
          <p>Elige un lugar para girar su maqueta, acercarte a sus detalles o encontrarlo en el mapa.</p>
        </header>
        <CinematicCity />
      </section>

      <section id="recorridos" className={styles.routes} aria-labelledby="routes-title">
        <div className={styles.routesCopy}>
          <Route size={27} strokeWidth={1.5} aria-hidden />
          <h2 id="routes-title">¿A dónde vamos?</h2>
          <p>Elige un destino y abre el planificador. Con tu cuenta puedes comparar distancia, tiempo y riesgo registrado a pie, en bicicleta o en auto.</p>
        </div>
        <RoutePicker />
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
