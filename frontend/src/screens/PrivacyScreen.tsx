import BackLine from '../app/BackLine';
import { Link } from 'react-router';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import './PrivacyScreen.css';

/** Who runs the site: the GDPR wants a name and a way to reach them (ADR 0033). */
const OWNER = { name: 'Marius Kiplesund', email: 'mariuskip@hotmail.com' };

/**
 * The privacy notice (ADR 0033), linked in the footer. It says what the code and the
 * hosting really do, so a change to either (a new field, a new provider, how long logs or
 * backups are kept) changes this page too, and its date.
 */
function PrivacyScreen() {
  return (
    <article className="privacy-screen">
      <PageTitle title={pageTitle('Privacy')} />
      <BackLine />
      <h1>Privacy</h1>
      <p className="note privacy-lede">
        You can play without an account, and then your rounds are not saved on the server. When one
        could be on a leaderboard, only its game, how you answered, region, map (normal or hard),
        score and time are sent, to tell you the place it would get. For Fill the map in States and
        counties, which has no leaderboard, only the country is sent, to count the game. For A to Z,
        only that a letter was finished, and for Find the city and Overland, only that a round or a
        journey was. For the Daily voyage, your answers and times are sent, to score them and show
        you your place. There are no ads and no trackers.
      </p>

      <h2>Who is responsible</h2>
      <p>
        {OWNER.name} runs this site. Write to <a href={`mailto:${OWNER.email}`}>{OWNER.email}</a>{' '}
        with any question about your data.
      </p>

      <h2>What is stored, and why</h2>
      <dl className="privacy-list">
        <dt>Your account</dt>
        <dd>
          Your username, the date you registered and a scrambled form of your password (a hash) that
          can’t be read back. They are needed to give you an account.
        </dd>
        <dt>Your rounds</dt>
        <dd>
          The rounds you play while logged in: the questions, your answers and the times. For Fill
          the map, the countries you found and your time. For States and counties, how many you had
          right, which ones and your time. For A to Z, the most countries you found of each letter
          and when you collected it. For Find the city, your best round in each region and level:
          how many you found, in how many tries, how far off you were and when. For Overland, your
          best journey of each length: how many countries you named more than needed, your time and
          when. For the Daily voyage, also which days you played. They make your scores, your globe,
          your voyage and the leaderboards, the daily one too.{' '}
          <strong>Leaderboards are public</strong> and show your username, so don’t pick a name you
          want to keep private.
        </dd>
        <dt>Your player page</dt>
        <dd>
          Every player has a <strong>public page</strong>, which the leaderboards link to and anyone
          can open. It shows your username, the day you registered, how many rounds you have played
          and how many were perfect, your globe with the countries you have discovered and spotted,
          and your places on the leaderboards. It never shows your single rounds or answers, when
          you last played or your email address.
        </dd>
        <dt>Your email address, if you add one</dt>
        <dd>
          Only used to reset your password and to tell you when your password or address changes.
          Other players never see it. You can remove it at any time on your account page.
        </dd>
        <dt>Totals per day</dt>
        <dd>
          How many times the site was opened, and how many games were finished, accounts made and
          rounds saved. Only the numbers, to see how the site is used: nothing about who, no IP
          addresses, and no cookies for it.
        </dd>
        <dt>Server logs</dt>
        <dd>
          Each request to the site, with its time, the page asked for and your IP address. Your IP
          address is also used for a short while to slow down password guessing. This keeps the site
          working and safe, which is a legitimate interest.
        </dd>
      </dl>
      <p>
        Your account, rounds and email address are used to give you the account you asked for (the
        legal basis is our agreement with you). Without a username and password there is no account;
        everything else is optional. No decisions are made about you automatically.
      </p>

      <h2>In your browser</h2>
      <p>
        Two cookies, used only to keep you logged in and to protect forms. Your settings, the round
        you are playing or last finished, who logged out here, the region you picked, the way back
        between pages, whether you have seen the intro and whether there was a Daily voyage are kept
        in the browser’s own storage. None of it is sent anywhere until you save a round, except
        what is needed to tell you its place, as above. A Daily voyage you finish while logged out
        stays there until the next one, and is saved if you log in before that. The letters you play
        in A to Z while logged out stay there until someone logs in, and are then saved in that
        account.
      </p>

      <h2>Who handles the data</h2>
      <ul>
        <li>
          <strong>netcup</strong> (Germany) runs the server, which is in the EU.
        </li>
        <li>
          <strong>Lettermint</strong> (EU) sends the mail, and sees your address and the message.
        </li>
        <li>
          <strong>Backblaze</strong> (a US company) stores the backups in the Netherlands. They are
          encrypted before they get there, and Backblaze has no key.
        </li>
      </ul>
      <p>Your data is not sold or given to anyone else.</p>

      <h2>How long it is kept</h2>
      <ul>
        <li>
          Your account and rounds: until you delete the account on your{' '}
          <Link to="/account">account page</Link>. They then leave the site at once.
        </li>
        <li>Backups: up to 15 days, so a deleted account is gone from them after that.</li>
        <li>Server logs: up to 14 days.</li>
        <li>Totals per day: for good, as they are about no one.</li>
        <li>Sent mail: Lettermint keeps it for up to 28 days.</li>
        <li>
          A login: it ends after 90 days without a visit, also when you close the browser, or when
          you log out. A new password ends it on every other device.
        </li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask to see your data, get a copy of it, have it corrected or deleted, or object to
        or limit how it is used. Write to the address above. If you think your data is handled
        wrongly, you can also complain to the data protection authority where you live.
      </p>
      <p className="note privacy-date">Last changed on 28 December 2026.</p>
    </article>
  );
}

export default PrivacyScreen;
