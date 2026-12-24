import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  ArrowRight, ArrowUpRight, AudioLines, BookOpen, Compass, CornerDownRight,
  ListTree, MapPin, Route, Search, Video,
} from 'lucide-react';
import SearchBar from '../components/SearchBar';
import { CategoryIcon } from '../components/Category';
import Wordmark from '../components/ui/Logo';
import { buttonClasses } from '../utils/buttonClasses';
import { ENABLE_MENTORSHIP } from '../utils/featureFlags';
import PathStudy from './PathStudy';
import './home.css';

const journey = [
  {
    title: 'Discover options',
    text: 'Search by subject, skill or role. Pick a result that feels like a good place to begin.',
    sketch: <>
      <circle cx="21" cy="13" r="8" /><circle cx="21" cy="13" r="2" />
      <path d="m27 19 7 7 M45 10h26 M45 17h18" />
    </>,
  },
  {
    title: 'Explore pathways',
    text: 'Follow a branch of the career tree. Look at what each choice opens up next.',
    sketch: <>
      <path d="M12 16h18c12 0 8-10 20-10h16 M30 16c12 0 8 10 20 10h16" />
      <circle cx="10" cy="16" r="3" /><circle cx="69" cy="6" r="3" /><circle cx="69" cy="26" r="3" />
    </>,
  },
  {
    title: 'Build your roadmap',
    text: 'Summarise the path you chose to see its timeline, possible outcomes and advice.',
    sketch: <>
      <path d="m11 24 22-9h13l20-8 M66 13V2l8 3-8 2" />
      <circle cx="11" cy="24" r="3" /><circle cx="35" cy="15" r="3" />
    </>,
  },
];

function FeatureShowcase() {
  return (
    <section id="field-guide" className="atlas-shell atlas-section" aria-labelledby="guide-title">
      <p className="atlas-kicker">The field guide</p>
      <div className="atlas-section-heading">
        <h2 id="guide-title">Tools for the journey.</h2>
        <p>Find a starting point, trace a route, and hear from the people in the field.</p>
      </div>
      <div className="atlas-bento">
        <article className="atlas-feature atlas-search-card">
          <p className="atlas-label"><Search size={16} /> Discovery</p>
          <h3>Start with a subject.</h3>
          <p>Search the career tree for a subject, skill or role. If there are few matches, ask AI for suggestions.</p>
          <div className="atlas-specimen" aria-hidden="true">
            <span><BookOpen size={17} /> Biology</span>
            <span><CornerDownRight size={15} /> Subject match</span>
          </div>
        </article>
        <article className="atlas-feature atlas-branch-card">
          <p className="atlas-label"><ListTree size={16} /> Exploration</p>
          <h3>Look beyond one route.</h3>
          <p>See how streams, branches and skills connect in the career tree.</p>
          <svg viewBox="0 0 300 60" fill="none" aria-hidden="true" className="atlas-fork">
            <path d="M8 39H86C131 39 119 9 167 9H278 M86 39H195C220 39 220 52 246 52H268" stroke="currentColor" />
            {[ [8,39], [86,39], [278,9], [268,52] ].map(([x,y]) => (
              <circle key={x} cx={x} cy={y} r="4" fill="var(--color-blush)" />
            ))}
          </svg>
        </article>
        <article className="atlas-feature atlas-roadmap-card">
          <p className="atlas-label"><Route size={16} /> Roadmaps</p>
          <h3>Keep the thread.</h3>
          <p>Turn the steps you select into a personal career summary.</p>
          <div className="atlas-index" aria-hidden="true">
            <span>Timeline</span><span>Outcomes</span><span>Advice</span>
          </div>
        </article>
        {ENABLE_MENTORSHIP && (
          <article className="atlas-feature atlas-mentor-card">
            <div className="atlas-sound" aria-hidden="true">
              {[12, 20, 14, 32, 48, 27, 61, 83, 54, 95, 70, 42, 62, 38, 23, 34, 14].map((height, i) => (
                <i key={i} style={{ height: `${height}%` }} />
              ))}
            </div>
            <p className="atlas-label"><AudioLines size={16} /> Perspectives</p>
            <h3>Hear from mentors.</h3>
            <p>Watch professionals share what studying and working in their fields is really like.</p>
            <Link to="/experts" className="atlas-inline-link"><Video size={16} /> Meet the mentors <ArrowUpRight size={15} /></Link>
          </article>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  const { rootNode } = useSelector((s) => s.tree);

  return (
    <div className="career-atlas" id="landing-top">
      <section className="atlas-hero" aria-labelledby="atlas-title">
        <div className="atlas-shell atlas-hero-grid">
          <div className="atlas-hero-copy">
            <p className="atlas-kicker"><Compass size={16} /> AI career counselling</p>
            <h1 id="atlas-title">Follow your<br /><span>curiosity.</span></h1>
            <p className="atlas-intro">Start with a subject you love. Explore where it could take you, from your next class to a future career.</p>
            <label htmlFor="main-search-input" className="atlas-search-label">Find your starting point</label>
            <SearchBar large />
            {rootNode ? (
              <Link className="atlas-inline-link" to="/tree">
                <CategoryIcon node={rootNode} className="size-4" /> Resume: {rootNode.label} <ArrowRight size={15} />
              </Link>
            ) : (
              <Link className="atlas-inline-link" to="/tree">Or browse the career tree <ArrowRight size={15} /></Link>
            )}
          </div>
          <PathStudy />
        </div>
      </section>

      <FeatureShowcase />

      <section className="atlas-shell atlas-section atlas-journey" id="how-it-works" aria-labelledby="journey-title">
        <p className="atlas-kicker">How it works</p>
        <div className="atlas-section-heading"><h2 id="journey-title">From interest to direction.</h2></div>
        <ol>
          {journey.map(({ sketch, title, text }, index) => (
            <li key={title}>
              <div className="atlas-stop" aria-hidden="true">
                <span>0{index + 1}</span>
                <svg viewBox="0 0 80 32" fill="none" stroke="currentColor" strokeWidth="1.5">{sketch}</svg>
              </div>
              <h3>{title}</h3><p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="atlas-shell atlas-final" aria-labelledby="start-title">
        <div className="atlas-horizon">
          <p className="atlas-kicker"><MapPin size={15} /> Your starting point</p>
          <h2 id="start-title">Where will you<br /><span>go from here?</span></h2>
          <Link className={buttonClasses({ variant: 'secondary', className: 'atlas-launch' })} to="/tree">
            Explore the career tree <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <footer className="atlas-shell atlas-footer">
        <Wordmark asLink />
        <nav aria-label="Footer">
          <a href="#field-guide">Field guide</a>
          <a href="#how-it-works">How it works</a>
          <Link to="/tree">Career tree</Link>
          {ENABLE_MENTORSHIP && <Link to="/experts">Mentors</Link>}
          <Link to="/privacy">Privacy</Link>
        </nav>
      </footer>
    </div>
  );
}
