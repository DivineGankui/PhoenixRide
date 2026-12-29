import { useEffect, useState } from 'react'
import { useMotion, useReveals } from './useMotion.js'
import { usePreloader } from './usePreloader.js'
import { Header } from './components/Navigation.jsx'
import Footer from './components/Footer.jsx'
import { Hero, Services, HowItWorks } from './components/Home.jsx'
import Corporate from './components/Business.jsx'
import Contact from './components/Contact.jsx'
import Tracking from './components/Tracking.jsx'
import Booking from './components/Booking.jsx'

export default function App() {
  const [service, setService] = useState('')

  const [tracking, setTracking] = useState(null)
  const motion = useMotion()
  usePreloader(motion.reduced)
  useReveals(motion.reduced)

  // Support links shared from the original single-page website.
  useEffect(() => {
    const section = document.getElementById(window.location.hash.slice(1))
    section?.scrollIntoView({ behavior: 'instant' })
  }, [])

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main">
        <Hero reduced={motion.reduced} />
        <Services onSelect={setService} />
        <HowItWorks />
        <Tracking reduced={motion.reduced} selection={tracking} />
        <Corporate onSelect={setService} />
        <Booking service={service} onSelect={setService} onTrack={setTracking} />
        <Contact />
      </main>
      <Footer motion={motion} onSelect={setService} />
    </>
  )
}
