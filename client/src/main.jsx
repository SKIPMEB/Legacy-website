import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AlertCircle,
  AlertTriangle,
  Activity,
  BadgeCheck,
  Bell,
  BookOpen,
  Bot,
  Bug,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Command,
  Download,
  FileText,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPinned,
  Menu,
  Megaphone,
  MessageSquare,
  Moon,
  PenLine,
  Search,
  Send,
  Server,
  Radio,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  StickyNote,
  Sun,
  Ticket,
  UserRound,
  Users,
  Wrench,
  X
} from 'lucide-react';
import './index.css';
import { api, categoryLabels, formatDate, statusLabels } from './lib/api.js';
import { captureClientError, initErrorMonitoring } from './lib/error-monitoring.js';
import { isNavItemActive } from './lib/navigation.js';

const DISCORD_INVITE_URL = 'https://discord.gg/tuXBpTKj9S';
const SERVER_SEARCH_TITLE = 'Legacy Roleplay - svensk FiveM server';
const LEGAL_UPDATED_AT = '16 juli 2026';
const LEGAL_TERMS_VERSION = '2.0';
const LEGAL_PRIVACY_VERSION = '2.0';
const HEAD_OF_DEVELOPMENT_ROLE_ID = '1286375145908473896';
const PORTAL_ACCESS_LABELS = {
  open: 'Alla inloggade',
  whitelist: 'Whitelist och uppåt',
  staff: 'Staff och uppåt',
  admin: 'Admin och uppåt',
  dev: 'Dev/HoD/Owner',
  owner: 'Owner/HoD'
};
const PORTAL_PAGE_KEY_BY_PATH = {
  '/admin': 'admin-dashboard',
  '/admin/stats': 'admin-dashboard',
  '/admin/search': 'staff-search',
  '/admin/reports': 'player-reports-live',
  '/admin/tickets/questions': 'support-questions',
  '/admin/tickets/reports': 'player-reports',
  '/admin/tickets': 'staff-tickets',
  '/admin/appeals': 'appeals',
  '/admin/warnings': 'warnings',
  '/admin/staff-notes': 'staff-notes',
  '/admin/application-history': 'application-history',
  '/admin/two-factor': 'two-factor',
  '/admin/applications': 'applications',
  '/admin/closed-tickets': 'closed-tickets',
  '/admin/ban-reviews': 'ban-reviews',
  '/admin/content': 'content',
  '/admin/announcements': 'announcements',
  '/admin/staff-activity': 'staff-activity',
  '/admin/ip-bans': 'ip-bans',
  '/admin/dev-tickets': 'dev-tickets',
  '/admin/dev-todo': 'dev-todo',
  '/admin/dev-system-status': 'system-status',
  '/admin/dev-live-map': 'live-map',
  '/admin/dev-backups': 'backups',
  '/admin/dev-gitea': 'dev-gitea',
  '/admin/dev-installer': 'dev-installer',
  '/admin/dev-fivem-configs': 'fivem-configs',
  '/admin/dev-changelog': 'dev-changelog',
  '/admin/dev-notes': 'dev-notes',
  '/admin/dev-sessions': 'dev-sessions',
  '/admin/dev-audit-log': 'dev-audit-log',
  '/admin/maintenance': 'maintenance',
  '/admin/owner-gitea': 'owner-gitea',
  '/admin/owner-discord-bot': 'owner-discord-bot',
  '/admin/owner-roles': 'owner-roles',
  '/admin/owner-security': 'owner-security',
  '/admin/owner-tests': 'owner-tests',
  '/admin/owner-portal-settings': 'owner-portal-settings'
};

const privacySections = [
  {
    title: 'Vem ansvarar för uppgifterna?',
    text: 'Legacy Roleplay ansvarar för de personuppgifter som behandlas i Legacy Portal, Discord-boten, whitelist-systemet, FiveM-kopplingen, support/tickets, moderering, devverktyg och administrativa system. Kontakt sker via Legacy Roleplays Discord eller via support/ticket i portalen.'
  },
  {
    title: 'Vilka system policyn gäller',
    text: 'Policyn gäller Legacy Portal, Discord-login, Discord-boten, whitelist och ansökningsflöden, tickets och rapporter, överklaganden, ban review, personalanteckningar, admin- och ownerverktyg, devpaneler, Gitea/devprogram, livekarta, FiveM-telemetri, serverkö, systemstatus, backups och säkerhetsfunktioner.'
  },
  {
    title: 'Discord-login och roller',
    text: 'När du loggar in via Discord behandlas Discord-ID, användarnamn, visningsnamn, avatar/profilbild, Discord-roller och information om medlemskap i Legacy Roleplays Discord. Detta används för inloggning, rollstyrning, menyer, whitelist, staff/dev/admin/owner-behörigheter, säkerhet och för att visa rätt funktioner i portalen.'
  },
  {
    title: 'Whitelist, ansökningar och historik',
    text: 'När du skickar in en ansökan behandlas de uppgifter du fyller i, exempelvis karaktärsnamn, ålder, erfarenhet, varför du vill spela, berättelse, regelsvar, bildbevis om funktionen används, beslut, status, handläggare, tidpunkter och interna anteckningar. Godkända och nekade ansökningar kan sparas i ansökningshistorik så staff/admin kan följa tidigare beslut och förhindra missbruk.'
  },
  {
    title: 'Tickets, support, rapporter och överklaganden',
    text: 'Vi behandlar supportfrågor, spelarrapporter, buggrapporter, utvecklarärenden, interna kommentarer, tilldelningar, claim-historik, ansvariga staff/admin, svar, bilagor, status, stängda ärenden och överklaganden. Detta behövs för support, trygghet, uppföljning, intern samordning och administration.'
  },
  {
    title: 'FiveM-server, livekarta och serverkö',
    text: 'För serverkö, livekarta och koppling mellan portal och FiveM kan vi behandla Discord-ID, server-ID/source, karaktärsnamn, citizen ID, license, license2, FiveM-ID, Steam-ID, jobb, duty-status, position, heading, hälsa, ping, köstatus, anslutningstid, återanslutning, inaktivitet och rapporter från spelet. Livekartan är avsedd för behöriga staff/dev/admin och används för support, säkerhet och drift.'
  },
  {
    title: 'Moderering, bans och säkerhet',
    text: 'Vi behandlar varningar, strikes, bans, ban review, IP-blockeringar, orsaker, bevis, staffanteckningar, personalåtgärder, vem som gjorde en åtgärd, när den gjordes, relaterade tickets och auditloggar. Detta används för att hantera regelbrott, skydda communityn, utreda missbruk och kunna följa upp beslut.'
  },
  {
    title: 'Devverktyg, Gitea och installerare',
    text: 'För utvecklare kan portalen behandla Gitea-användarnamn, repo-access, issue/PR-kopplingar, Actions-status, dev-todos, kommentarer, tilldelningar, installationsförfrågningar, installer-metadata, tokenstatus, revoked/locked-status och uppgifter som behövs för att skydda devprogrammet mot spridning. Om installeraren rapporterar klientinformation kan Windows-användarnamn, hostname och maskin-hash behandlas för säkerhet och spårbarhet.'
  },
  {
    title: 'Discord-boten',
    text: 'Discord-boten kan behandla Discord-ID, användarnamn, roller, kanal-ID, meddelanden som skickas via botfunktioner, välkomstflöden, tempvoice-data, automod-träffar, bad words, repetitiv text, varningar, notiser, DM till berörda användare och loggar för kritiska händelser. Botkonfigurationen kan ändras i portalen av behöriga roller.'
  },
  {
    title: 'Tekniska uppgifter, sessioner och fel',
    text: 'Portalen kan behandla IP-adress, user-agent, sessions-ID, inloggningstid, senaste aktivitet, aktiva sessioner, misslyckade inloggningar, rate limit-händelser, serverfel, frontendfel, systemstatus, backup-loggar, återställningsloggar och säkerhetslarm. Detta används för drift, felsökning, säkerhet, missbruksskydd och incidenthantering.'
  },
  {
    title: 'Tvåfaktor och känsliga adminåtgärder',
    text: 'För staff/admin/dev/owner kan 2FA-hemligheter sparas krypterat, återställningskoder hashade och användning av 2FA loggas. Tvåfaktor används för att skydda känsliga åtgärder som bans, dataradering, säkerhetssidor och åtkomst till interna verktyg.'
  },
  {
    title: 'Cookies och lokal lagring',
    text: 'Nödvändiga sessionscookies används för inloggning, säkerhet och rätt behörighet. Lokalt på din enhet kan portalen spara cookieval, tema, menyinställningar, senaste vyer och liknande. Valfria kategorier, till exempel externa medier och inställningar, styrs av kakrutan.'
  },
  {
    title: 'Varför uppgifterna behandlas',
    text: 'Uppgifterna används för att tillhandahålla portalen, Discord-login, whitelist, serverkö, tickets, rapporter, livekarta, moderering, rollstyrning, adminpanel, devflöden, Gitea-kopplingar, Discord-bot, säkerhet, backup, felsökning och kommunikation med spelare.'
  },
  {
    title: 'Rättslig grund',
    text: 'Behandlingen sker främst för att tillhandahålla tjänsten och hantera medlemskap/åtkomst, samt utifrån berättigat intresse för säkerhet, moderering, support, drift, intern kontroll och skydd mot missbruk. Samtycke används för frivilliga val, till exempel vissa cookieval eller externa medier. Vissa loggar kan behövas för att uppfylla rättsliga krav eller hantera rättsliga anspråk.'
  },
  {
    title: 'Vilka som kan se uppgifterna',
    text: 'Endast behöriga personer inom Legacy Roleplay får åtkomst när det behövs för deras uppdrag. Exempel: staff ser support och spelarrapporter, admin ser historik och moderering, dev ser teknisk drift/devärenden, owner och Head of Development ser owner- och säkerhetsverktyg. Behörigheter styrs via Discord-roller och portalen. Vi säljer inte personuppgifter.'
  },
  {
    title: 'Externa tjänster och mottagare',
    text: 'Discord används för login, roller, DM, notiser och community. FiveM/Cfx.re används för spelserverfunktioner. Gitea används för kod, issues, PR och utvecklarflöden. Hosting, domän, DNS, backups, felövervakning och säkerhetsverktyg kan behandla teknisk information när det behövs för drift och säkerhet.'
  },
  {
    title: 'Lagringstid och radering',
    text: `Vi sparar inte personuppgifter längre än vad som behövs för ändamålet. Detta är vår normala lagringsplan:

• Konto, Discord-ID, namn, avatar och roller: så länge du använder portalen eller är medlem i Legacy Roleplay. Efter avslutad användning raderas eller anonymiseras uppgifterna normalt inom 30 dagar, om de inte behövs för säkerhet, moderering, rollhistorik eller tvist.
• Whitelist-ansökningar: aktiva ansökningar sparas under handläggningen. Godkända eller nekade ansökningar sparas normalt upp till 24 månader för historik, överklagan, abuse-skydd och administration.
• Tickets, support, buggrapporter, spelarrapporter och överklaganden: sparas normalt upp till 24 månader efter att ärendet stängts. Ärenden som gäller allvarliga regelbrott, säkerhet eller tvist kan sparas längre.
• Serverkö, livekarta, inloggningar, senaste aktivitet och sessionsdata: sparas normalt 30–90 dagar. Livepositioner används normalt som aktuell snapshot och ersätts löpande, men kopplade identifierare kan sparas enligt övriga punkter.
• FiveM-identifierare, till exempel citizen ID, license, license2, FiveM-ID och Steam-ID: sparas så länge de behövs för whitelist, serveråtkomst, kö, säkerhet och koppling mellan portal och spelserver. Vid avslutad åtkomst raderas eller anonymiseras de normalt inom 12 månader, om de inte behövs för moderering eller säkerhet.
• Moderering, varningar, bans, IP-bans, bevis och staffanteckningar: sparas så länge åtgärden är aktiv och normalt upp till 36 månader efter senaste relevanta händelse. Permanenta bans och allvarliga säkerhetsärenden kan sparas så länge det behövs för att skydda communityn.
• Audit logs, adminåtgärder, owneråtgärder och säkerhetsloggar: sparas normalt 12 månader. Kritiska säkerhetsloggar kan sparas längre vid incident, missbruk eller försök till intrång.
• IP-adresser och tekniska loggar: sparas normalt 90–180 dagar för säkerhet, felsökning och skydd mot missbruk. IP-bans sparas så länge bannen behövs.
• 2FA-data för staff: sparas så länge 2FA är aktiverat eller staffrollen kräver det. Återställningskoder tas bort när de byts eller stängs av.
• Devprogram, Gitea-konton, installerförfrågningar och tokens: sparas så länge personen har devåtkomst och normalt upp till 12 månader efter återkallad åtkomst, om uppgifterna inte behövs för säkerhet eller spårbarhet.
• Discord-botkonfiguration och automod-loggar: sparas så länge de behövs för drift, moderering, felsökning och uppföljning.
• Cookieval, tema och menyinställningar: sparas tills du ändrar dem, rensar webbläsaren eller de inte längre behövs.
• Godkännande av användarvillkor och integritetspolicy: sparas så länge kontot används och normalt upp till 24 månader efter senaste användning, för att kunna visa vilken version du accepterat och när.
• Backuper: sparas normalt som korttidsbackup, exempelvis senaste 20 backuperna eller upp till cirka 30 dagar, beroende på driftinställning.

Om du begär radering gör vi en bedömning. Vissa uppgifter kan behöva sparas längre om de krävs för säkerhet, pågående ärende, regelbrott, rättsligt anspråk eller teknisk drift. När uppgifter inte längre behövs ska de raderas eller anonymiseras.`
  },
  {
    title: 'Dina rättigheter',
    text: 'Du kan begära information om vilka uppgifter som behandlas, rättelse av felaktiga uppgifter, radering när det är möjligt, begränsning, invända mot viss behandling och i vissa fall dataportabilitet. Vissa uppgifter kan behöva sparas om de krävs för säkerhet, moderering, tvister, rättsliga anspråk eller teknisk drift.'
  },
  {
    title: 'Säkerhet',
    text: 'Vi använder rollstyrning, sessionshantering, rate limits, 2FA för känsliga åtgärder, auditloggar, backupkontroller, behörighetskontroller och tekniska skydd för att minska risken för obehörig åtkomst, missbruk och dataförlust.'
  },
  {
    title: 'Ändringar',
    text: 'Om policyn ändras väsentligt behöver du öppna den nya policyn och bekräfta den uppdaterade versionen innan du fortsätter använda portalen.'
  }
];

const termsSections = [
  {
    title: 'Godkännande',
    text: 'För att använda Legacy Portal behöver du öppna och acceptera användarvillkoren samt öppna och bekräfta integritetspolicyn. Om versionerna ändras kan du behöva läsa och godkänna dem igen innan du fortsätter.'
  },
  {
    title: 'Konto och inloggning',
    text: 'Du loggar in via Discord och ansvarar själv för ditt Discord-konto. Du får inte logga in som någon annan, dela konto för att kringgå regler, manipulera roller, kringgå tvåfaktor eller försöka komma åt funktioner du inte har behörighet till.'
  },
  {
    title: 'Användning av portalen',
    text: 'Portalen ska användas seriöst för whitelist, information, support, tickets, serverkö, spelarrapporter, överklaganden, utvecklingsflöden och kontakt med staff. Du får inte spamma, störa, överbelasta, scanna, attackera, försöka hacka, kringgå systemet eller missbruka API:er, formulär eller automatiserade funktioner.'
  },
  {
    title: 'Whitelist och ansökningar',
    text: 'När du skickar en ansökan ansvarar du för att informationen är korrekt och att materialet är ditt eller att du har rätt att använda det. Legacy Roleplay kan godkänna, neka, begära komplettering, spara historik eller ta bort whitelist vid regelbrott, falska uppgifter, missbruk eller säkerhetsrisk.'
  },
  {
    title: 'Support och tickets',
    text: 'Tickets ska användas för riktiga frågor, support, spelarrapporter, buggar och utvecklingsärenden. Falska ärenden, spam, hot, trakasserier, personangrepp, doxxing, bevisförfalskning eller missbruk kan leda till begränsad åtkomst, varning eller avstängning.'
  },
  {
    title: 'FiveM-servern',
    text: 'När du använder serverkön, livefunktioner eller ansluter till FiveM ansvarar du för att följa Legacy Roleplays regler, rollspelskrav och instruktioner från staff. Whitelist och serveråtkomst är en behörighet, inte en rättighet, och kan begränsas vid missbruk eller säkerhetsrisk.'
  },
  {
    title: 'Roller och behörigheter',
    text: 'Portalen visar olika menyer beroende på Discord-roll, till exempel owner, Head of Development, admin, staff, utvecklare, whitelist eller användare. Du får bara använda funktioner för det syfte rollen är avsedd för. Att en funktion syns betyder inte att den får missbrukas.'
  },
  {
    title: 'Innehåll du skickar',
    text: 'Du ansvarar för information, texter, bevis, bilder, tickets, rapporter, ansökningar, kommentarer och meddelanden du skickar. Du får inte skicka olagligt innehåll, känsliga personuppgifter om andra utan grund, hot, trakasserier, skadlig kod, exploiter, läckta tokens, falsk information eller material som bryter mot Discord/FiveM-regler.'
  },
  {
    title: 'Staff, admin, owner och utvecklare',
    text: 'Staff/admin/dev/owner får endast använda interna verktyg för Legacy Roleplays drift, support, moderering, säkerhet och utveckling. Känsliga åtgärder kan kräva tvåfaktor och loggas i auditlogg. Det är inte tillåtet att exportera, dela, sälja eller sprida interna uppgifter, devprogram, Gitea-tokens, backups eller spelaruppgifter.'
  },
  {
    title: 'Devprogram och Gitea',
    text: 'Devprogram, Gitea-konton, repo-access, tokens, installerare och nedladdningspaket är personliga. De får inte delas med andra. Legacy Roleplay kan spärra devprogram, återkalla tokens, ta bort repo-access och logga installationsmetadata vid misstänkt läcka, missbruk eller avslutad roll.'
  },
  {
    title: 'Discord-boten och automod',
    text: 'Discord-boten får användas för tempvoice, välkomstflöden, automod, roller, notiser, DM, alerts, ticketflöden och serveradministration. Försök att kringgå automod, spamma boten eller missbruka botkommandon kan leda till åtgärder.'
  },
  {
    title: 'Moderering',
    text: 'Legacy Roleplay får varna, ge strikes, begränsa, neka, stänga av, IP-blockera eller banna användare vid regelbrott, säkerhetsrisk, missbruk, falska uppgifter eller beteende som skadar communityn. Vissa permabans kan hamna i ban review för senare granskning.'
  },
  {
    title: 'Drift och tillgänglighet',
    text: 'Portalen, Discord-boten, Gitea, FiveM-servern och kringliggande system kan vara nere för underhåll, uppdateringar, backup, säkerhetsåtgärder eller tekniska problem. Vi garanterar inte oavbruten tillgänglighet och kan tillfälligt stänga funktioner vid incidenter.'
  },
  {
    title: 'Säkerhet och förbjudna åtgärder',
    text: 'Du får inte försöka kringgå inloggning, rate limits, 2FA, rollkontroller, API-skydd, Discord OAuth, Gitea-behörigheter, IP-blockeringar eller andra skydd. Du får inte försöka göra attacker, stress-tester, scraping eller automatisering mot portalen/servern utan uttryckligt godkännande från owner.'
  },
  {
    title: 'Ändringar',
    text: 'Villkor, regler och funktioner kan uppdateras. Vid större ändringar behöver du öppna och acceptera den nya versionen innan du fortsätter använda portalen.'
  },
  {
    title: 'Kontakt',
    text: 'Frågor om villkor, integritet eller dina uppgifter tas via Legacy Roleplays Discord eller portalens support/tickets.'
  }
];


initErrorMonitoring();
window.addEventListener('error', (event) => {
  captureClientError(event.error || event.message, { source: 'window.error' });
});
window.addEventListener('unhandledrejection', (event) => {
  captureClientError(event.reason, { source: 'unhandledrejection' });
});

class PortalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    captureClientError(error, {
      source: 'react',
      componentStack: String(info.componentStack || '').slice(0, 4000)
    });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center bg-slate-950 p-5 text-white">
        <div className="card max-w-lg text-center">
          <AlertCircle className="mx-auto text-red-300" size={44} />
          <h1 className="mt-4 text-3xl font-black">Sidan kunde inte visas</h1>
          <p className="mt-3 text-slate-400">Felet har rapporterats automatiskt. Ladda om sidan och försök igen.</p>
          <button className="btn-primary mt-6" onClick={() => window.location.reload()}>Ladda om sidan</button>
        </div>
      </div>
    );
  }
}

function requestTwoFactorConfirmation(action, targetId, message) {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent('legacy-two-factor-confirm', {
      detail: { action, targetId: String(targetId), message, resolve }
    }));
  });
}

function requestPortalConfirm(options) {
  const detail = typeof options === 'string'
    ? { message: options }
    : { ...(options || {}) };
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent('legacy-confirm', {
      detail: {
        title: detail.title || 'Bekräfta åtgärd',
        message: detail.message || 'Vill du fortsätta?',
        confirmText: detail.confirmText || 'Fortsätt',
        cancelText: detail.cancelText || 'Avbryt',
        tone: detail.tone || 'warning',
        resolve
      }
    }));
  });
}

async function confirmSensitiveAction(action, targetId, message) {
  const needsTwoFactor = action === 'discord-ban' || action === 'ban-review-decision' || action === 'ip-ban';
  if (needsTwoFactor) {
    return requestTwoFactorConfirmation(action, targetId, message);
  }
  if (!(await requestPortalConfirm({ message, confirmText: 'Bekräfta', tone: 'warning' }))) return null;
  const result = await api('/api/staff/action-confirmations', {
    method: 'POST',
    body: JSON.stringify({ action, targetId: String(targetId) })
  });
  return result.token;
}

function PortalConfirmModal() {
  const [request, setRequest] = useState(null);

  useEffect(() => {
    const open = (event) => {
      setRequest((current) => {
        current?.resolve(false);
        return event.detail;
      });
    };
    window.addEventListener('legacy-confirm', open);
    return () => window.removeEventListener('legacy-confirm', open);
  }, []);

  useEffect(() => {
    if (!request) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        request.resolve(false);
        setRequest(null);
      }
      if (event.key === 'Enter') {
        request.resolve(true);
        setRequest(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [request]);

  if (!request) return null;

  const close = (value) => {
    request.resolve(Boolean(value));
    setRequest(null);
  };
  const destructive = request.tone === 'danger';

  return (
    <div className="fixed inset-0 z-[110] grid place-items-center bg-[#02070d]/80 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="portal-confirm-title">
      <button type="button" className="absolute inset-0 cursor-default" onClick={() => close(false)} aria-label="Stäng bekräftelse" />
      <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-[#091923] p-6 shadow-[0_30px_100px_rgba(0,0,0,.65)] light:bg-white sm:p-8">
        <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-cyan-300/10 blur-3xl" />
        <div className="absolute -bottom-20 -left-20 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
            <div className={`grid h-14 w-14 place-items-center rounded-2xl border ${destructive ? 'border-red-300/20 bg-red-300/10 text-red-200' : 'border-cyan-300/20 bg-cyan-300/10 text-cyan-200'}`}>
              <AlertTriangle size={27} />
            </div>
            <button type="button" className="btn-soft h-10 w-10 p-0" onClick={() => close(false)} aria-label="Stäng"><X size={18} /></button>
          </div>
          <p className="mt-6 text-xs font-black uppercase tracking-[0.25em] text-cyan-300">Legacy Portal</p>
          <h2 id="portal-confirm-title" className="mt-2 text-3xl font-black">{request.title}</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-400 light:text-slate-600">{request.message}</p>
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <button type="button" className="btn-soft justify-center" onClick={() => close(false)}>{request.cancelText || 'Avbryt'}</button>
            <button type="button" className={`${destructive ? 'btn-danger' : 'btn-primary'} justify-center`} onClick={() => close(true)}>
              {request.confirmText || 'Fortsätt'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TwoFactorConfirmModal() {
  const [request, setRequest] = useState(null);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const inputRefs = useRef([]);

  useEffect(() => {
    const open = (event) => {
      setRequest((current) => {
        current?.resolve(null);
        return event.detail;
      });
      setDigits(['', '', '', '', '', '']);
      setRecoveryCode('');
      setRecoveryMode(false);
      setError('');
      setLoading(false);
      window.setTimeout(() => inputRefs.current[0]?.focus(), 50);
    };
    window.addEventListener('legacy-two-factor-confirm', open);
    return () => window.removeEventListener('legacy-two-factor-confirm', open);
  }, []);

  useEffect(() => {
    if (!request) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) {
        request.resolve(null);
        setRequest(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [request, loading]);

  if (!request) return null;

  const close = () => {
    if (loading) return;
    request.resolve(null);
    setRequest(null);
  };

  const setDigit = (index, value) => {
    const digit = String(value).replace(/\D/g, '').slice(-1);
    setDigits((current) => current.map((item, itemIndex) => itemIndex === index ? digit : item));
    setError('');
    if (digit && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowLeft' && index > 0) inputRefs.current[index - 1]?.focus();
    if (event.key === 'ArrowRight' && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    setDigits(Array.from({ length: 6 }, (_, index) => pasted[index] || ''));
    inputRefs.current[Math.min(pasted.length, 6) - 1]?.focus();
  };

  const submit = async (event) => {
    event.preventDefault();
    const twoFactorCode = recoveryMode ? recoveryCode.trim() : digits.join('');
    if ((!recoveryMode && twoFactorCode.length !== 6) || (recoveryMode && !twoFactorCode)) {
      setError(recoveryMode ? 'Skriv din återställningskod.' : 'Fyll i alla sex siffror.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await api('/api/staff/action-confirmations', {
        method: 'POST',
        body: JSON.stringify({
          action: request.action,
          targetId: request.targetId,
          twoFactorCode
        })
      });
      request.resolve(result.token);
      setRequest(null);
    } catch (err) {
      setError(err.message);
      setDigits(['', '', '', '', '', '']);
      setRecoveryCode('');
      window.setTimeout(() => inputRefs.current[0]?.focus(), 50);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-[#02070d]/80 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="two-factor-title">
      <button type="button" className="absolute inset-0 cursor-default" onClick={close} aria-label="Stäng tvåfaktorsdialog" />
      <form onSubmit={submit} className="two-factor-confirm relative w-full max-w-md overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-[#091923] p-6 shadow-[0_30px_100px_rgba(0,0,0,.65)] sm:p-8">
        <div className="two-factor-confirm-glow" />
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200">
              <Shield size={27} />
            </div>
            <button type="button" className="btn-soft h-10 w-10 p-0" onClick={close} disabled={loading} aria-label="Stäng"><X size={18} /></button>
          </div>
          <p className="mt-6 text-xs font-black uppercase tracking-[0.25em] text-cyan-300">Säkerhetskontroll</p>
          <h2 id="two-factor-title" className="mt-2 text-3xl font-black">Tvåfaktorsautentisering</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-400">{request.message}</p>

          {!recoveryMode ? (
            <div className="mt-7">
              <p className="mb-3 text-sm font-bold text-slate-300">Kod från Google eller Microsoft Authenticator</p>
              <div className="grid grid-cols-6 gap-2" onPaste={handlePaste}>
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => { inputRefs.current[index] = element; }}
                    value={digit}
                    onChange={(event) => setDigit(index, event.target.value)}
                    onKeyDown={(event) => handleKeyDown(index, event)}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    aria-label={`Siffra ${index + 1}`}
                    className="two-factor-digit"
                    disabled={loading}
                  />
                ))}
              </div>
            </div>
          ) : (
            <label className="mt-7 block">
              <span className="mb-3 block text-sm font-bold text-slate-300">Återställningskod</span>
              <input
                autoFocus
                className="input font-mono uppercase tracking-widest"
                value={recoveryCode}
                onChange={(event) => {
                  setRecoveryCode(event.target.value.toUpperCase());
                  setError('');
                }}
                placeholder="XXXXX-XXXXX"
                autoComplete="off"
                disabled={loading}
              />
            </label>
          )}

          {error && <div className="mt-4 rounded-2xl border border-red-400/25 bg-red-500/10 p-3 text-sm font-bold text-red-200">{error}</div>}

          <div className="mt-6 flex flex-col gap-3">
            <LoadingButton className="btn-primary w-full" loading={loading} loadingText="Verifierar...">
              <BadgeCheck size={19} /> Verifiera och fortsätt
            </LoadingButton>
            <button
              type="button"
              className="text-sm font-bold text-cyan-300 transition hover:text-cyan-200"
              onClick={() => {
                setRecoveryMode((current) => !current);
                setError('');
              }}
              disabled={loading}
            >
              {recoveryMode ? 'Använd Authenticator-kod' : 'Använd en återställningskod'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function useRoute() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (to) => {
    const target = new URL(to, window.location.origin);
    if (`${target.pathname}${target.search}${target.hash}` === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
    window.history.pushState({}, '', `${target.pathname}${target.search}${target.hash}`);
    setPath(target.pathname);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return { path, navigate };
}

function readPrivacyConsent() {
  try {
    return JSON.parse(localStorage.getItem('legacy-cookie-consent') || 'null');
  } catch {
    return null;
  }
}

function usePrivacyConsent() {
  const [consent, setConsent] = useState(readPrivacyConsent);
  useEffect(() => {
    const handleConsent = (event) => setConsent(event.detail || readPrivacyConsent());
    window.addEventListener('legacy-cookie-consent-changed', handleConsent);
    return () => window.removeEventListener('legacy-cookie-consent-changed', handleConsent);
  }, []);
  return consent;
}

function PrivacyImage({ src, alt = '', className = '', ...props }) {
  const consent = usePrivacyConsent();
  const external = /^https?:\/\//i.test(String(src || ''));
  if (external && !consent?.externalMedia) {
    return (
      <span
        className={`grid place-items-center bg-[linear-gradient(135deg,rgba(38,122,128,.35),rgba(243,160,135,.22))] text-[#fff1c7] ${className}`}
        title="Externa bilder är avstängda i cookieinställningarna"
      >
        <UserRound size={18} />
      </span>
    );
  }
  return <img src={src} alt={alt} className={className} {...props} />;
}

function useTheme() {
  const preferencesAllowed = () => {
    const consent = readPrivacyConsent();
    return Boolean(consent?.preferences);
  };
  const [theme, setTheme] = useState(preferencesAllowed() ? (localStorage.getItem('legacy-theme') || 'dark') : 'dark');
  useEffect(() => {
    document.documentElement.classList.remove('light', 'dark');
    const resolved = theme === 'auto' ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme;
    document.documentElement.classList.add(resolved);
    if (preferencesAllowed()) localStorage.setItem('legacy-theme', theme);
    else localStorage.removeItem('legacy-theme');
  }, [theme]);
  useEffect(() => {
    const handleConsent = (event) => {
      if (event.detail?.preferences === false) setTheme('dark');
    };
    window.addEventListener('legacy-cookie-consent-changed', handleConsent);
    return () => window.removeEventListener('legacy-cookie-consent-changed', handleConsent);
  }, []);
  return { theme, setTheme };
}

function useBootstrap() {
  const [state, setState] = useState({
    loading: true,
    user: null,
    application: null,
    home: null,
    maintenance: false,
    legal: { required: false, termsVersion: LEGAL_TERMS_VERSION, privacyVersion: LEGAL_PRIVACY_VERSION }
  });

  const refresh = async () => {
    const [me, home] = await Promise.all([api('/api/me'), api('/api/home')]);
    let legal = { required: false, termsVersion: LEGAL_TERMS_VERSION, privacyVersion: LEGAL_PRIVACY_VERSION };
    if (me.user) {
      try {
        legal = await api('/api/legal/status');
      } catch {
        legal = { required: false, termsVersion: LEGAL_TERMS_VERSION, privacyVersion: LEGAL_PRIVACY_VERSION, unavailable: true };
      }
    }
    setState({ loading: false, user: me.user, application: me.application, home, maintenance: Boolean(me.maintenance), legal });
  };

  useEffect(() => {
    refresh().catch(() => setState((old) => ({ ...old, loading: false })));
  }, []);

  useEffect(() => {
    if (!state.user?.id) return undefined;
    let active = true;
    let lastCheck = 0;
    const checkRoles = async () => {
      if (!active || document.visibilityState === 'hidden') return;
      lastCheck = Date.now();
      try {
        const result = await api('/api/me/refresh-roles');
        if (!active) return;
        if (result.user) {
          const roleSnapshot = (user) => JSON.stringify({
            roles: [...(user?.roles || [])].map(String).sort(),
            displayRole: user?.displayRole,
            isOwner: Boolean(user?.isOwner),
            isHeadOfDevelopment: Boolean(user?.isHeadOfDevelopment),
            isDeveloper: Boolean(user?.isDeveloper),
            isAdmin: Boolean(user?.isAdmin),
            canAccessDev: Boolean(user?.canAccessDev),
            hasApprovedDevProgram: Boolean(user?.hasApprovedDevProgram),
            canAccessFivemConfigs: Boolean(user?.canAccessFivemConfigs),
            canAccessAdmin: Boolean(user?.canAccessAdmin),
            canManageTickets: Boolean(user?.canManageTickets),
            canAccessWhitelist: Boolean(user?.canAccessWhitelist),
            twoFactorRequiredForInternalTools: Boolean(user?.twoFactorRequiredForInternalTools),
            hasTwoFactorEnabled: Boolean(user?.hasTwoFactorEnabled),
            requiresTwoFactorSetup: Boolean(user?.requiresTwoFactorSetup)
          });
          setState((current) => (
            result.changed || roleSnapshot(current.user) !== roleSnapshot(result.user)
              ? { ...current, user: result.user }
              : current
          ));
        }
      } catch {
        // A temporary Discord outage must neither remove cached permissions
        // nor cause a visible page update.
      }
    };
    const timer = window.setInterval(checkRoles, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck >= 30_000) void checkRoles();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    void checkRoles();
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [state.user?.id]);

  return { ...state, refresh };
}

function useNotifications(enabled) {
  const [data, setData] = useState({ notifications: [], unread: 0 });

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    let loading = false;
    const load = async () => {
      if (!active || loading || document.visibilityState === 'hidden') return;
      loading = true;
      try {
        const next = await api('/api/staff/notifications');
        if (active) setData(next);
      } catch {
        // Notifications are non-critical and will retry on the next interval.
      } finally {
        loading = false;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void load();
    const timer = window.setInterval(load, 30_000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);

  const markAllRead = async () => {
    if (!data.unread) return;
    setData((current) => ({
      ...current,
      unread: 0,
      notifications: current.notifications.map((item) => ({ ...item, is_read: 1 }))
    }));
    await api('/api/staff/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ all: true })
    }).catch(() => {});
  };

  return { data, markAllRead };
}

function isDiscordLoginHref(href) {
  const value = String(href || '').trim();
  if (!value) return false;
  if (value === '/auth/discord') return true;
  if (value.startsWith('/auth/discord?')) return true;
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin && url.pathname === '/auth/discord';
  } catch {
    return false;
  }
}

function PreDiscordLegalGate({ user }) {
  const [open, setOpen] = useState(false);
  const [legalModal, setLegalModal] = useState('');
  const [openedTerms, setOpenedTerms] = useState(false);
  const [openedPrivacy, setOpenedPrivacy] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acknowledgedPrivacy, setAcknowledgedPrivacy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [targetUrl, setTargetUrl] = useState('/auth/discord');

  const openConsent = (href = '/auth/discord') => {
    setTargetUrl(href || '/auth/discord');
    setError('');
    setLegalModal('');
    setOpenedTerms(false);
    setOpenedPrivacy(false);
    setAcceptedTerms(false);
    setAcknowledgedPrivacy(false);
    setOpen(true);
  };

  const continueToDiscord = async (href = '/auth/discord') => {
    if (user) {
      window.location.href = href;
      return;
    }
    setChecking(true);
    setError('');
    try {
      const status = await api('/api/legal/preauth/status');
      if (!status.required) {
        window.location.href = href;
        return;
      }
      openConsent(href);
    } catch (err) {
      setTargetUrl(href || '/auth/discord');
      setError(err.message || 'Kunde inte kontrollera villkoren. Försök igen.');
      setOpen(true);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const handleClick = (event) => {
      const anchor = event.target?.closest?.('a[href]');
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (!isDiscordLoginHref(href)) return;
      event.preventDefault();
      if (checking || saving) return;
      void continueToDiscord(href);
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, [checking, saving, user]);

  useEffect(() => {
    if (user) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('legal') !== 'required') return;
    params.delete('legal');
    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash || ''}`;
    window.history.replaceState({}, '', nextUrl || '/');
    openConsent('/auth/discord');
  }, [user]);

  const submit = async (event) => {
    event.preventDefault();
    if (!openedTerms || !openedPrivacy) {
      setError('Du behöver öppna både användarvillkoren och integritetspolicyn innan du kan godkänna.');
      return;
    }
    if (!acceptedTerms || !acknowledgedPrivacy) {
      setError('Du behöver kryssa i båda rutorna innan du kan fortsätta till Discord-login.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const result = await api('/api/legal/preauth/accept', {
        method: 'POST',
        body: JSON.stringify({ acceptedTerms, acknowledgedPrivacy })
      });
      window.location.href = result.redirectUrl || targetUrl || '/auth/discord';
    } catch (err) {
      setError(err.message || 'Kunde inte spara godkännandet.');
      setSaving(false);
    }
  };

  const openLegalDocument = (type) => {
    setLegalModal(type);
  };

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-[130] grid place-items-center bg-[#02070d]/90 p-3 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="pre-discord-legal-title">
        <form onSubmit={submit} className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-blue-300/20 bg-[#07131d] shadow-[0_30px_100px_rgba(0,0,0,.75)] light:bg-white">
          <button
            type="button"
            className="absolute right-5 top-5 rounded-2xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 light:border-slate-200 light:text-slate-700"
            onClick={() => setOpen(false)}
            aria-label="Stäng"
            disabled={saving}
          >
            <X size={18} />
          </button>

          <div className="border-b border-white/10 p-5 pr-14 sm:p-7 sm:pr-16 light:border-slate-200">
            <p className="text-xs font-black uppercase tracking-[0.25em] text-blue-300">Innan Discord-login</p>
            <h2 id="pre-discord-legal-title" className="mt-2 text-3xl font-black sm:text-4xl">Godkänn för att fortsätta</h2>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400 light:text-slate-600">
              Innan du skickas vidare till Discord behöver du acceptera Legacy Roleplays användarvillkor och bekräfta att du har läst integritetspolicyn. När du har godkänt sparas det, så du slipper göra om det så länge versionerna inte ändras.
            </p>
          </div>

          <div className="overflow-y-auto p-5 sm:p-7">
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-3xl border border-blue-300/20 bg-blue-500/10 p-5">
                <h3 className="flex items-center gap-2 text-xl font-black"><FileText size={20} /> Det du godkänner</h3>
                <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300 light:text-slate-700">
                  <li>Du accepterar portalens användarvillkor, serverregler och att portalen får användas för whitelist, support och administration.</li>
                  <li>Du bekräftar att du har fått information om hur personuppgifter behandlas.</li>
                  <li>Efter godkännande skickas du vidare till Discords inloggning.</li>
                  <li>Godkännandet kopplas till ditt Discord-konto efter lyckad inloggning.</li>
                </ul>
              </section>

              <section className="rounded-3xl border border-emerald-300/20 bg-emerald-500/10 p-5">
                <h3 className="flex items-center gap-2 text-xl font-black"><Shield size={20} /> Uppgifter som används</h3>
                <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300 light:text-slate-700">
                  <li>Discord-ID, namn, avatar och roller för inloggning och behörigheter.</li>
                  <li>Whitelist-ansökan, tickets, rapporter och moderering när du använder portalen.</li>
                  <li>IP-adress, user-agent och sessionsdata för säkerhet, felsökning och missbruksskydd.</li>
                  <li>Godkännandet sparas med version, datum och teknisk information.</li>
                </ul>
              </section>
            </div>

            <div className="mt-5 rounded-3xl border border-amber-300/20 bg-amber-500/10 p-5">
              <h3 className="flex items-center gap-2 text-xl font-black"><Clock3 size={20} /> Lagringstid</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300 light:text-slate-700">
                Ansökningar och tickets sparas normalt upp till 24 månader. Sessioner, serverkö och tekniska inloggningsdata sparas normalt 30–90 dagar. Säkerhetsloggar sparas normalt upp till 12 månader. Moderering, bans och bevis kan sparas längre vid regelbrott eller säkerhetsärenden. Fullständig lagringsplan finns i integritetspolicyn.
              </p>
            </div>

            <div className="mt-5 rounded-3xl border border-white/10 bg-white/[0.04] p-5 light:border-slate-200 light:bg-slate-50">
              <div className="mb-4 flex flex-wrap gap-2 text-sm font-bold">
                <button type="button" className={openedTerms ? 'btn-primary' : 'btn-soft'} onClick={() => openLegalDocument('terms')}>
                  {openedTerms ? 'Användarvillkor godkända' : 'Öppna användarvillkor'}
                </button>
                <button type="button" className={openedPrivacy ? 'btn-primary' : 'btn-soft'} onClick={() => openLegalDocument('privacy')}>
                  {openedPrivacy ? 'Integritetspolicy bekräftad' : 'Öppna integritetspolicy'}
                </button>
              </div>
              <p className="mb-4 text-xs font-bold text-slate-500">
                Dokumenten måste scrollas till slutet och godkännas i popupen.
              </p>
              <label className="flex gap-3 text-sm font-bold leading-6">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0"
                  checked={acceptedTerms}
                  onChange={(event) => setAcceptedTerms(event.target.checked)}
                  disabled={saving || !openedTerms}
                />
                <span className={!openedTerms ? 'text-slate-500' : ''}>Jag accepterar Legacy Roleplays användarvillkor version {LEGAL_TERMS_VERSION}.</span>
              </label>
              <label className="mt-4 flex gap-3 text-sm font-bold leading-6">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0"
                  checked={acknowledgedPrivacy}
                  onChange={(event) => setAcknowledgedPrivacy(event.target.checked)}
                  disabled={saving || !openedPrivacy}
                />
                <span className={!openedPrivacy ? 'text-slate-500' : ''}>Jag har läst och förstått integritetspolicyn version {LEGAL_PRIVACY_VERSION}.</span>
              </label>
              {error && <div className="mt-4"><ErrorBox message={error} /></div>}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7 light:border-slate-200">
            <button type="button" className="text-left text-sm font-bold text-slate-400 hover:text-blue-300" onClick={() => setOpen(false)} disabled={saving}>
              Jag godkänner inte just nu
            </button>
            <button className="btn-primary justify-center" disabled={saving || !openedTerms || !openedPrivacy || !acceptedTerms || !acknowledgedPrivacy} aria-busy={saving}>
              {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
              <LogIn size={18} />
              {saving ? 'Sparar...' : (checking ? 'Kontrollerar...' : 'Godkänn och fortsätt till Discord')}
            </button>
          </div>
        </form>
      </div>
      <LegalDocumentModal
        type={legalModal}
        onClose={() => setLegalModal('')}
        onRead={(type) => {
          if (type === 'terms') {
            setOpenedTerms(true);
            setAcceptedTerms(true);
          }
          if (type === 'privacy') {
            setOpenedPrivacy(true);
            setAcknowledgedPrivacy(true);
          }
        }}
      />
    </>
  );
}

function App() {
  const { path, navigate } = useRoute();
  const { theme, setTheme } = useTheme();
  const { loading, user, application, home, maintenance, legal, refresh } = useBootstrap();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const internalToolsUnlocked = !user?.twoFactorRequiredForInternalTools || user?.hasTwoFactorEnabled;
  const notifications = useNotifications(Boolean(user?.canManageTickets && internalToolsUnlocked));

  const ctx = { path, navigate, user, application, home, maintenance, legal, refresh, theme, setTheme };

  if (loading) return <Loading />;
  if (maintenance && !user?.canAccessDev) return <MaintenanceScreen user={user} />;

  const isPublic = ['/', '/login', '/terms', '/privacy'].includes(path) || (path === '/updates' && !user);

  return (
    <div className="legacy-v7 legacy-v5 legacy-shell min-h-screen overflow-hidden text-slate-100 light:text-slate-950">
      {isPublic ? (
        path === '/terms'
          ? <LegalPage type="terms" />
          : path === '/privacy'
            ? <LegalPage type="privacy" />
            : path === '/updates'
              ? <UpdatesArchivePage home={home} />
              : <Landing {...ctx} />
      ) : (
        <div className="flex min-h-screen">
          <Sidebar {...ctx} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
          <main className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-hidden lg:pl-72">
            <MobileHeader user={user} navigate={navigate} notifications={notifications} onOpen={() => setSidebarOpen(true)} />
            {user?.canManageTickets && internalToolsUnlocked && (
              <div className="fixed right-6 top-5 z-50 hidden lg:block">
                <NotificationCenter navigate={navigate} notifications={notifications} />
              </div>
            )}
            <div className="portal-main-content mx-auto min-w-0 w-full max-w-[1500px] flex-1 overflow-x-hidden px-4 py-5 pb-28 sm:px-6 lg:px-9 lg:py-9">
              <Router {...ctx} />
            </div>
            {user && (
              <MobileBottomNav
                user={user}
                application={application}
                path={path}
                navigate={navigate}
                menuOpen={sidebarOpen}
                onOpenMenu={() => setSidebarOpen(true)}
              />
            )}
          </main>
        </div>
      )}
      <PortalConfirmModal />
      <TwoFactorConfirmModal />
      <PreDiscordLegalGate user={user} />
      <LegalAcceptanceModal user={user} legal={legal} refresh={refresh} />
      <CookieConsent />
    </div>
  );
}

function Router(props) {
  const { path, user, navigate } = props;

  if (path === '/updates') return <UpdatesArchivePage home={props.home} embedded navigate={navigate} />;
  if (!user && path !== '/') return <NeedLogin />;
  if (path === '/dashboard') return <Dashboard {...props} />;
  if (path === '/apply') return <ApplyPage {...props} />;
  if (path === '/application') return <MyApplication {...props} />;
  if (path === '/tickets') {
    return <TicketsPage {...props} endpoint="/api/tickets?scope=mine" title="Mina ärenden" subtitle="Skapa och följ dina egna frågor, buggrapporter och spelarrapporter." />;
  }
  if (path.startsWith('/tickets/')) return <TicketDetail {...props} ticketId={path.split('/').pop()} />;
  if (path === '/queue') return <QueuePage {...props} />;
  if (path === '/appeals') return <AppealsPage {...props} />;
  if (path === '/regler') return <ContentPage {...props} slug="regler" />;
  if (path === '/lagbok') return <ContentPage {...props} slug="lagbok" requiresWhitelist />;
  if (path === '/kortkommandon') return <ContentPage {...props} slug="kortkommandon" requiresWhitelist />;
  if (path.startsWith('/admin')) return <AdminPage {...props} />;

  return <RouteFallback />;
}

function RouteFallback() {
  useEffect(() => {
    window.history.replaceState({}, '', '/dashboard');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);
  return <LoadingCard />;
}

function MaintenanceScreen({ user }) {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-950 p-5 text-white">
      <div className="card max-w-xl text-center">
        <Wrench className="mx-auto text-amber-300" size={48} />
        <h1 className="mt-5 text-4xl font-black">Underhåll pågår</h1>
        <p className="mt-3 text-slate-400">Portalen och FiveM-anslutningen är tillfälligt stängda. Endast utvecklare kan komma in.</p>
        {!user && <a className="btn-primary mt-6" href="/auth/discord"><LogIn size={18} /> Logga in som utvecklare</a>}
        {user && <a className="btn-soft mt-6" href="/logout"><LogOut size={18} /> Logga ut</a>}
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-950 text-white">
      <div className="text-center">
        <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
        <p className="text-sm text-slate-400">Laddar Legacy Portal...</p>
      </div>
    </div>
  );
}

function Landing({ home }) {
  const server = home?.server || {};
  return (
    <div className="public-v5-layout min-h-screen">
      <PublicSidebar path="/" />
      <div className="public-v5-content relative min-h-screen">
      <header className="public-mobile-header legacy-public-header relative z-10 flex items-center justify-between px-5 py-4">
        <Logo />
        <div className="flex items-center gap-3">
          <a className="btn-soft hidden sm:inline-flex" href="/updates">Uppdateringar</a>
          <a className="btn-primary" href="/auth/discord"><LogIn size={18} /> Logga in</a>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl px-5 pb-20 pt-8 sm:px-8 lg:pt-10">
        <div className="legacy-hero public-banner relative grid items-center overflow-hidden rounded-2xl px-6 py-10 sm:px-10 lg:min-h-[390px]">
          <div className="relative z-10">
            <div className="legacy-kicker v7-kicker mb-5 inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-400/10 px-4 py-2 text-sm font-semibold text-blue-200 light:text-blue-700">
              <Sparkles size={16} /> Legacy Portal V7
            </div>
            <h1 className="legacy-hero-title max-w-3xl text-5xl font-black tracking-tight sm:text-6xl lg:text-[4.4rem] lg:leading-[1]">
              Legacy <span>Roleplay</span>
            </h1>
            <p className="v7-hero-copy mt-6 max-w-2xl text-lg leading-8 text-slate-300 light:text-slate-700">
              En renare portal för ansökan, staffarbete, utveckling, livekarta, Discord-bot och drift — byggd för att kännas snabb på mobil och tydlig på desktop.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a className="btn-primary px-7 py-4 text-base" href="/auth/discord"><LogIn size={19} /> Ansök med Discord</a>
              <a className="btn-soft px-7 py-4 text-base" href="/updates"><Megaphone size={19} /> Läs nyheter</a>
              <a className="btn-soft px-7 py-4 text-base" href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer"><MessageSquare size={19} /> Gå med i Discord</a>
            </div>
            <div className="legacy-manifest mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] font-black uppercase tracking-[0.22em]">
              <span>Los Santos</span><i />
              <span>Serious Roleplay</span><i />
              <span>Community First</span>
            </div>
            <div className="mt-8 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Server" value={server.online ? 'Ansluten' : 'Frånkopplad'} />
              <Stat label="Spelare" value={`${server.players || 0}/${server.maxPlayers || 0}`} />
              <Stat label="Ärenden" value="Webb" />
              <Stat label="Discord" value="Kopplat" />
            </div>
          </div>

          <div className="public-feature-panel glass legacy-hero-card relative z-10 rounded-3xl p-3">
            <div className="rounded-[1.5rem] border border-white/10 bg-slate-950/60 p-5 light:bg-white/70">
              <img src="/images/legacy-logo.png" alt="Legacy Roleplay" className="mx-auto mb-5 h-36 w-36 object-contain sm:h-44 sm:w-44" />
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-400">Legacy Roleplay</p>
                  <h2 className="text-2xl font-bold">Vitlisteöversikt</h2>
                </div>
                <div className="rounded-2xl bg-emerald-400/10 px-3 py-2 text-sm font-bold text-emerald-300 light:text-emerald-700">
                  {server.online ? 'Direkt' : 'Status'}
                </div>
              </div>
              <div className="space-y-3">
                {[
                  ['Discord login', 'Säkert konto och roller'],
                  ['Ansökan', 'Status direkt i portalen'],
                  ['Ärenden', 'Support, rapporter och buggar'],
                  ['Control center', 'Staff, dev, owner och bot']
                ].map(([title, desc]) => (
                  <div className="v7-feature-row flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.06] p-4 light:border-slate-200 light:bg-slate-50" key={title}>
                    <div>
                      <p className="font-bold">{title}</p>
                      <p className="text-sm text-slate-400 light:text-slate-600">{desc}</p>
                    </div>
                    <ChevronRight className="text-blue-300" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <section className="legacy-home-banner mt-5" aria-label="Legacy Roleplay Los Santos">
          <img
            src="/images/legacy-banner.png"
            alt="Legacy Roleplay med Los Santos skyline"
            loading="lazy"
            decoding="async"
            className="h-44 w-full object-cover sm:aspect-[3/1] sm:h-auto"
          />
        </section>

        <section className="mt-10 grid gap-4 rounded-3xl border border-blue-400/20 bg-blue-500/10 p-6 text-slate-300 light:border-blue-200 light:bg-blue-50 light:text-slate-700 sm:p-8" aria-labelledby="seo-legacy-title">
          <p className="text-sm font-black uppercase tracking-[0.25em] text-blue-300 light:text-blue-700">Svensk FiveM roleplay</p>
          <h2 id="seo-legacy-title" className="text-2xl font-black text-white light:text-slate-950 sm:text-3xl">{SERVER_SEARCH_TITLE}</h2>
          <p className="max-w-3xl leading-7">
            Legacy Roleplay är en svensk FiveM-server för seriöst GTA RP med whitelist, serverkö, support, regler, nyheter och aktiv community.
            Portalen används för att ansöka, följa din status, läsa information och hålla kontakt med staff och spelare.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <a className="btn-primary w-full justify-center sm:w-auto" href="/auth/discord"><LogIn size={18} /> Ansök till whitelist</a>
            <a className="btn-soft w-full justify-center sm:w-auto" href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer"><MessageSquare size={18} /> Gå med i Discord</a>
          </div>
        </section>

        <section id="start" className="mt-16">
          <div className="mb-6 text-center">
            <p className="text-sm font-black uppercase tracking-[0.25em] text-blue-300">Tre enkla steg</p>
            <h2 className="mt-2 text-3xl font-black sm:text-4xl">Börja spela</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['1', 'Logga in med Discord', 'Koppla ditt riktiga Discord-konto säkert till portalen.'],
              ['2', 'Skicka din ansökan', 'Besvara vitlistefrågorna och följ beslutet direkt på hemsidan.'],
              ['3', 'Gå med i serverkön', 'Efter godkännande får du rollen och kan ansluta genom FiveM-kön.']
            ].map(([number, title, text]) => (
              <div className="card relative overflow-hidden" key={number}>
                <span className="absolute right-4 top-2 text-6xl font-black text-blue-400/10">{number}</span>
                <div className="grid h-10 w-10 place-items-center rounded-2xl bg-blue-500 text-lg font-black text-white">{number}</div>
                <h3 className="mt-4 text-xl font-black">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400 light:text-slate-600">{text}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-center">
            <a className="btn-primary w-full justify-center py-4 sm:w-auto" href="/auth/discord"><LogIn size={18} /> Börja med Discord</a>
          </div>
        </section>

        <section id="faq" className="mt-16">
          <div className="mb-6">
            <p className="text-sm font-black uppercase tracking-[0.25em] text-blue-300">Hjälp</p>
            <h2 className="mt-2 text-3xl font-black sm:text-4xl">Vanliga frågor</h2>
          </div>
          <FaqAccordion />
        </section>

        <section id="announcements" className="mt-16">
          <HomeAnnouncements announcements={home?.announcements || []} showAllLink />
        </section>
      </main>
      <SiteFooter server={server} />
      </div>
    </div>
  );
}

function UpdatesArchivePage({ home, embedded = false, navigate }) {
  const [state, setState] = useState({ loading: true, announcements: [], error: '' });

  useEffect(() => {
    api('/api/announcements')
      .then((data) => setState({ loading: false, announcements: data.announcements || [], error: '' }))
      .catch((error) => setState({ loading: false, announcements: [], error: error.message }));
  }, []);

  const content = (
    <>
      {embedded ? (
        <div className="mb-8">
          <p className="text-sm font-black uppercase tracking-[0.25em] text-blue-300">Legacy Roleplay</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Uppdateringar</h1>
          <p className="mt-4 max-w-2xl leading-7 text-slate-400 light:text-slate-600">
            Nyheter, ändringar och viktig information från Legacy-teamet.
          </p>
        </div>
      ) : (
        <>
          <a className="mb-7 inline-flex items-center gap-2 text-sm font-bold text-blue-300 transition hover:text-blue-200" href="/">
            <ChevronLeft size={17} /> Till startsidan
          </a>
          <div className="mb-8">
            <p className="text-sm font-black uppercase tracking-[0.25em] text-blue-300">Legacy Roleplay</p>
            <h1 className="mt-3 text-4xl font-black sm:text-5xl">Alla uppdateringar</h1>
            <p className="mt-4 max-w-2xl leading-7 text-slate-400 light:text-slate-600">
              Nyheter, ändringar och viktig information från Legacy-teamet – samlat på ett ställe.
            </p>
          </div>
        </>
      )}

      {state.loading && <div className="card text-slate-400">Laddar uppdateringar...</div>}
      {state.error && <ErrorBox message={state.error} />}
      {!state.loading && !state.error && state.announcements.length === 0 && (
        <div className="card text-slate-400">Det finns inga publicerade uppdateringar än.</div>
      )}
      {!state.loading && !state.error && state.announcements.length > 0 && (
        <div className="grid items-start gap-5 md:grid-cols-2">
          {state.announcements.map((item) => <AnnouncementCard item={item} key={item.id} />)}
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-5">
        {content}
      </div>
    );
  }

  return (
    <div className="public-v5-layout min-h-screen">
      <PublicSidebar path="/updates" />
      <div className="public-v5-content relative flex min-h-screen flex-col">
        <header className="public-mobile-header legacy-public-header relative z-10 flex items-center justify-between px-5 py-4">
          <Logo />
          <a className="btn-primary" href="/auth/discord"><LogIn size={18} /> Logga in</a>
        </header>
        <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-10 sm:px-8 lg:pt-14">
          {content}
        </main>
        <SiteFooter server={home?.server || {}} />
      </div>
    </div>
  );
}

function PublicSidebar({ path = '/' }) {
  const links = [
    { label: 'Hem', href: '/', icon: Home },
    { label: 'Uppdateringar', href: '/updates', icon: Megaphone },
    { label: 'Börja spela', href: '/#start', icon: ClipboardList },
    { label: 'Vanliga frågor', href: '/#faq', icon: MessageSquare },
    { label: 'Villkor', href: '/terms', icon: FileText }
  ];
  return (
    <aside className="public-sidebar">
      <Logo />
      <nav className="mt-10 space-y-1">
        {links.map((link) => (
          <a className={`public-nav-link ${path === link.href ? 'is-active' : ''}`} href={link.href} key={link.href}>
            <link.icon size={17} />
            <span>{link.label}</span>
          </a>
        ))}
      </nav>
      <div className="mt-auto space-y-2">
        <a className="public-nav-link public-login-link" href="/auth/discord"><LogIn size={17} /> Logga in</a>
        <a className="btn-primary w-full text-sm" href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer"><MessageSquare size={17} /> Gå med i Discord</a>
      </div>
    </aside>
  );
}

function LegalPage({ type }) {
  const privacy = type === 'privacy';
  const sections = privacy ? privacySections : termsSections;
  return (
    <div className="relative min-h-screen">
      <header className="relative z-10 mx-auto flex max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="/"><Logo /></a>
        <a className="btn-soft" href="/">Till startsidan</a>
      </header>
      <main className="relative z-10 mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <p className="text-sm font-black uppercase tracking-[0.25em] text-blue-300">Legacy Portal</p>
        <h1 className="mt-3 text-4xl font-black sm:text-5xl">{privacy ? 'Integritetspolicy' : 'Användarvillkor'}</h1>
        <p className="mt-3 text-sm text-slate-500">
          Senast uppdaterad: {LEGAL_UPDATED_AT} · Version {privacy ? LEGAL_PRIVACY_VERSION : LEGAL_TERMS_VERSION}
        </p>
        <div className="mt-6 rounded-3xl border border-blue-400/25 bg-blue-500/10 p-5 leading-7 text-slate-300 light:text-slate-700">
          {privacy
            ? 'Här förklarar vi tydligt vilka uppgifter Legacy Roleplay behandlar, varför de behövs, hur länge de sparas och vilka rättigheter du har.'
            : 'Här beskriver vi reglerna för att använda Legacy Portal, Discord, whitelist-systemet, supporten, serverkön och FiveM-servern.'}
        </div>
        <div className="mt-8 space-y-5">
          {sections.map((section) => (
            <section className="card" key={section.title}>
              <h2 className="text-xl font-black">{section.title}</h2>
              <p className="mt-3 whitespace-pre-wrap leading-7 text-slate-300 light:text-slate-700">{section.text}</p>
            </section>
          ))}
        </div>
        <div className="mt-8 rounded-3xl border border-amber-400/25 bg-amber-500/10 p-5 text-sm leading-7 text-amber-100 light:text-amber-800">
          Denna text är framtagen för Legacy Roleplays portal och ska ses som en praktisk GDPR-anpassad grund. För helt juridiskt säker bedömning bör serverledningen låta en jurist kontrollera slutversionen.
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function LegalDocumentModal({ type, onClose, onRead }) {
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState(false);
  const contentRef = useRef(null);

  const checkScrollEnd = () => {
    const element = contentRef.current;
    if (!element) return;
    const reachedEnd = element.scrollTop + element.clientHeight >= element.scrollHeight - 24;
    if (reachedEnd) setHasScrolledToEnd(true);
  };

  useEffect(() => {
    setHasScrolledToEnd(false);
    if (!type) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const element = contentRef.current;
      if (!element || element.scrollHeight <= element.clientHeight + 8) {
        setHasScrolledToEnd(true);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [type]);

  if (!type) return null;
  const privacy = type === 'privacy';
  const sections = privacy ? privacySections : termsSections;
  const title = privacy ? 'Integritetspolicy' : 'Användarvillkor';
  const version = privacy ? LEGAL_PRIVACY_VERSION : LEGAL_TERMS_VERSION;
  const confirmationText = privacy
    ? 'Jag bekräftar integritetspolicyn'
    : 'Jag godkänner användarvillkoren';
  const completeRead = () => {
    if (!hasScrolledToEnd) return;
    onRead?.(type);
    onClose?.();
  };
  return (
    <div className="fixed inset-0 z-[160] grid place-items-center bg-[#02070d]/92 p-3 backdrop-blur-lg" role="dialog" aria-modal="true" aria-labelledby="legal-document-title">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-blue-300/20 bg-[#07131d] shadow-[0_30px_100px_rgba(0,0,0,.8)] light:bg-white">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-7 light:border-slate-200">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.25em] text-blue-300">Legacy Portal</p>
            <h2 id="legal-document-title" className="mt-2 text-3xl font-black sm:text-4xl">{title}</h2>
            <p className="mt-2 text-sm text-slate-500">Senast uppdaterad: {LEGAL_UPDATED_AT} · Version {version}</p>
          </div>
          <button type="button" className="btn-soft h-11 w-11 shrink-0 p-0" onClick={onClose} aria-label="Stäng">
            <X size={18} />
          </button>
        </div>

        <div ref={contentRef} onScroll={checkScrollEnd} className="overflow-y-auto p-5 sm:p-7">
          <div className="rounded-3xl border border-blue-400/25 bg-blue-500/10 p-5 leading-7 text-slate-300 light:text-slate-700">
            {privacy
              ? 'Här förklarar vi tydligt vilka uppgifter Legacy Roleplay behandlar, varför de behövs, hur länge de sparas och vilka rättigheter du har.'
              : 'Här beskriver vi reglerna för att använda Legacy Portal, Discord, whitelist-systemet, supporten, serverkön och FiveM-servern.'}
          </div>
          <div className="mt-6 space-y-5">
            {sections.map((section) => (
              <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 light:border-slate-200 light:bg-slate-50" key={section.title}>
                <h3 className="text-xl font-black">{section.title}</h3>
                <p className="mt-3 whitespace-pre-wrap leading-7 text-slate-300 light:text-slate-700">{section.text}</p>
              </section>
            ))}
          </div>
          <div className="mt-6 rounded-3xl border border-amber-400/25 bg-amber-500/10 p-5 text-sm leading-7 text-amber-100 light:text-amber-800">
            Denna text är framtagen för Legacy Roleplays portal och ska ses som en praktisk GDPR-anpassad grund. För helt juridiskt säker bedömning bör serverledningen låta en jurist kontrollera slutversionen.
          </div>
          <div className="mt-6 rounded-3xl border border-emerald-400/25 bg-emerald-500/10 p-5 text-sm font-bold leading-7 text-emerald-100 light:text-emerald-800">
            {hasScrolledToEnd
              ? 'Du har scrollat igenom hela dokumentet. Nu kan du aktivt godkänna/bekräfta det.'
              : 'Scrolla hela vägen till slutet av dokumentet för att kunna godkänna/bekräfta det.'}
          </div>
        </div>

        <div className="border-t border-white/10 p-5 sm:p-7 light:border-slate-200">
          <button type="button" className="btn-primary w-full justify-center disabled:cursor-not-allowed disabled:opacity-50" onClick={completeRead} disabled={!hasScrolledToEnd}>
            {hasScrolledToEnd ? confirmationText : 'Scrolla till slutet för att fortsätta'}
          </button>
        </div>
      </div>
    </div>
  );
}

function LegalAcceptanceModal({ user, legal, refresh }) {
  const [legalModal, setLegalModal] = useState('');
  const [openedTerms, setOpenedTerms] = useState(false);
  const [openedPrivacy, setOpenedPrivacy] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acknowledgedPrivacy, setAcknowledgedPrivacy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!user || !legal?.required) return null;

  const submit = async (event) => {
    event.preventDefault();
    if (!openedTerms || !openedPrivacy) {
      setError('Du behöver öppna både användarvillkoren och integritetspolicyn innan du kan godkänna.');
      return;
    }
    if (!acceptedTerms || !acknowledgedPrivacy) {
      setError('Du behöver kryssa i båda rutorna för att fortsätta.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api('/api/legal/accept', {
        method: 'POST',
        body: JSON.stringify({ acceptedTerms, acknowledgedPrivacy })
      });
      await refresh();
    } catch (err) {
      setError(err.message || 'Kunde inte spara godkännandet.');
    } finally {
      setSaving(false);
    }
  };

  const openLegalDocument = (type) => {
    setLegalModal(type);
  };

  return (
    <>
      <div className="fixed inset-0 z-[120] grid place-items-center bg-[#02070d]/85 p-3 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="legal-accept-title">
        <form onSubmit={submit} className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-blue-300/20 bg-[#07131d] shadow-[0_30px_100px_rgba(0,0,0,.75)] light:bg-white">
        <div className="border-b border-white/10 p-5 sm:p-7 light:border-slate-200">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-blue-300">Första inloggningen</p>
          <h2 id="legal-accept-title" className="mt-2 text-3xl font-black sm:text-4xl">Godkänn villkor och integritet</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400 light:text-slate-600">
            För att fortsätta använda Legacy Portal behöver du aktivt acceptera användarvillkoren och bekräfta att du har läst integritetspolicyn.
          </p>
        </div>

        <div className="overflow-y-auto p-5 sm:p-7">
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-3xl border border-blue-300/20 bg-blue-500/10 p-5">
              <h3 className="flex items-center gap-2 text-xl font-black"><FileText size={20} /> Det vi behandlar</h3>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300 light:text-slate-700">
                <li>Discord-ID, användarnamn, visningsnamn, avatar och roller.</li>
                <li>Whitelist-ansökan, karaktärsinfo, status, beslut och adminanteckningar.</li>
                <li>Tickets, supportmeddelanden, buggrapporter, spelarrapporter och överklaganden.</li>
                <li>Serverkö, FiveM-koppling, spelarstatus och tekniska spelidentifierare när serverfunktionen använder dem.</li>
                <li>Moderering: varningar, bans, IP-bans, bevis, staffanteckningar och audit logs.</li>
                <li>Tekniska uppgifter: IP-adress, user-agent, session, säkerhetsloggar, backup-loggar och 2FA-data för staff.</li>
              </ul>
            </section>

            <section className="rounded-3xl border border-emerald-300/20 bg-emerald-500/10 p-5">
              <h3 className="flex items-center gap-2 text-xl font-black"><Shield size={20} /> Varför det behövs</h3>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300 light:text-slate-700">
                <li>För att logga in dig säkert via Discord.</li>
                <li>För att visa rätt menyer och behörigheter.</li>
                <li>För att hantera whitelist, serverkö, tickets och support.</li>
                <li>För att kunna moderera servern och skydda communityn.</li>
                <li>För att felsöka, stoppa missbruk och hålla portalen säker.</li>
              </ul>
              <div className="mt-5 flex flex-wrap gap-2 text-sm font-bold">
                <button type="button" className={openedTerms ? 'btn-primary' : 'btn-soft'} onClick={() => openLegalDocument('terms')}>
                  {openedTerms ? 'Användarvillkor godkända' : 'Öppna användarvillkor'}
                </button>
                <button type="button" className={openedPrivacy ? 'btn-primary' : 'btn-soft'} onClick={() => openLegalDocument('privacy')}>
                  {openedPrivacy ? 'Integritetspolicy bekräftad' : 'Öppna integritetspolicy'}
                </button>
              </div>
            </section>
          </div>

          <div className="mt-5 rounded-3xl border border-amber-300/20 bg-amber-500/10 p-5">
            <h3 className="flex items-center gap-2 text-xl font-black"><Clock3 size={20} /> Hur länge sparas uppgifterna?</h3>
            <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-300 light:text-slate-700">
              <li>Whitelist-ansökningar och tickets sparas normalt upp till 24 månader.</li>
              <li>Inloggning, sessionsdata och serverkö sparas normalt 30–90 dagar.</li>
              <li>Säkerhetsloggar och audit logs sparas normalt upp till 12 månader.</li>
              <li>Moderering, bans och bevis kan sparas längre om det behövs för säkerhet och regelbrott.</li>
              <li>Godkännande av villkor/policy sparas för att visa vilken version du accepterat.</li>
            </ul>
            <p className="mt-3 text-xs font-semibold leading-6 text-slate-400 light:text-slate-600">
              Fullständig lagringsplan finns i integritetspolicyn under “Lagringstid och radering”.
            </p>
          </div>

          <div className="mt-5 rounded-3xl border border-white/10 bg-white/[0.04] p-5 light:border-slate-200 light:bg-slate-50">
            <p className="mb-4 text-xs font-bold text-slate-500">
              Dokumenten måste scrollas till slutet och godkännas i popupen.
            </p>
            <label className="flex gap-3 text-sm font-bold leading-6">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                checked={acceptedTerms}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
                disabled={saving || !openedTerms}
              />
              <span className={!openedTerms ? 'text-slate-500' : ''}>Jag accepterar Legacy Roleplays användarvillkor version {legal.termsVersion || LEGAL_TERMS_VERSION}.</span>
            </label>
            <label className="mt-4 flex gap-3 text-sm font-bold leading-6">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                checked={acknowledgedPrivacy}
                onChange={(event) => setAcknowledgedPrivacy(event.target.checked)}
                disabled={saving || !openedPrivacy}
              />
              <span className={!openedPrivacy ? 'text-slate-500' : ''}>Jag har läst och förstått integritetspolicyn version {legal.privacyVersion || LEGAL_PRIVACY_VERSION}.</span>
            </label>
            {error && <div className="mt-4"><ErrorBox message={error} /></div>}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7 light:border-slate-200">
          <a className="text-sm font-bold text-slate-400 hover:text-blue-300" href="/logout">Jag godkänner inte, logga ut</a>
          <button className="btn-primary justify-center" disabled={saving || !openedTerms || !openedPrivacy || !acceptedTerms || !acknowledgedPrivacy} aria-busy={saving}>
            {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
            {saving ? 'Sparar...' : 'Godkänn och fortsätt'}
          </button>
        </div>
        </form>
      </div>
      <LegalDocumentModal
        type={legalModal}
        onClose={() => setLegalModal('')}
        onRead={(type) => {
          if (type === 'terms') {
            setOpenedTerms(true);
            setAcceptedTerms(true);
          }
          if (type === 'privacy') {
            setOpenedPrivacy(true);
            setAcknowledgedPrivacy(true);
          }
        }}
      />
    </>
  );
}


function SiteFooter({ server = {} }) {
  return (
    <footer className="relative z-10 border-t border-white/10 bg-slate-950/60 light:border-slate-200 light:bg-white/60">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-400">Vitlista, support och serverinformation för Legacy Roleplay.</p>
        </div>
        <div>
          <p className="text-sm font-black uppercase tracking-widest text-slate-500">Länkar</p>
          <div className="mt-4 grid gap-3 text-sm font-bold">
            <a className="hover:text-blue-300" href="/#faq">Vanliga frågor</a>
            <a className="hover:text-blue-300" href="/terms">Användarvillkor</a>
            <a className="hover:text-blue-300" href="/privacy">Integritetspolicy</a>
            <a className="hover:text-blue-300" href="/auth/discord">Logga in med Discord</a>
            <a className="hover:text-blue-300" href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer">Gå med i Discord-servern</a>
            <button
              type="button"
              className="w-fit text-left hover:text-blue-300"
              onClick={() => window.dispatchEvent(new Event('legacy-open-cookie-settings'))}
            >
              Kakinställningar
            </button>
          </div>
        </div>
        <div>
          <p className="text-sm font-black uppercase tracking-widest text-slate-500">Status</p>
          <div className="mt-4 flex items-center gap-2 text-sm font-bold">
            <span className={`h-2.5 w-2.5 rounded-full ${server.online ? 'bg-emerald-400' : 'bg-slate-500'}`} />
            {server.online ? `${server.players || 0}/${server.maxPlayers || 0} anslutna spelare` : 'Serverstatus inte tillgänglig'}
          </div>
          <p className="mt-5 text-xs text-slate-500">© {new Date().getFullYear()} Legacy Roleplay. Alla rättigheter förbehållna.</p>
        </div>
      </div>
    </footer>
  );
}

function CookieConsent() {
  const [consent, setConsent] = useState(readPrivacyConsent);
  const [open, setOpen] = useState(!consent);
  const [customizing, setCustomizing] = useState(false);
  const [choices, setChoices] = useState({
    necessary: true,
    preferences: consent?.preferences ?? false,
    analytics: consent?.analytics ?? false,
    externalMedia: consent?.externalMedia ?? false
  });

  useEffect(() => {
    const handleOpen = () => {
      const current = readPrivacyConsent();
      setChoices({
        necessary: true,
        preferences: current?.preferences ?? false,
        analytics: current?.analytics ?? false,
        externalMedia: current?.externalMedia ?? false
      });
      setCustomizing(true);
      setOpen(true);
    };
    window.addEventListener('legacy-open-cookie-settings', handleOpen);
    return () => window.removeEventListener('legacy-open-cookie-settings', handleOpen);
  }, []);

  const save = (next) => {
    const value = {
      necessary: true,
      preferences: Boolean(next.preferences),
      analytics: Boolean(next.analytics),
      externalMedia: Boolean(next.externalMedia),
      version: 2,
      savedAt: new Date().toISOString()
    };
    localStorage.setItem('legacy-cookie-consent', JSON.stringify(value));
    if (!value.preferences) localStorage.removeItem('legacy-theme');
    setConsent(value);
    setChoices(value);
    setOpen(false);
    setCustomizing(false);
    window.dispatchEvent(new CustomEvent('legacy-cookie-consent-changed', { detail: value }));
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:justify-center sm:p-5">
      <div className="legacy-cookie-panel w-full max-w-2xl overflow-hidden rounded-[2rem] border border-white/10 shadow-2xl">
        <div className="border-b border-white/10 p-5 sm:p-7">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(135deg,#fff1c7,#f3a087)] text-xl">🍪</div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.22em] text-blue-300">Din integritet</p>
              <h2 className="mt-1 text-2xl font-black">Du bestämmer vad som sparas</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Nödvändiga kakor krävs för säker inloggning. Övriga kategorier är frivilliga och kan ändras när som helst.
              </p>
            </div>
          </div>
        </div>

        {customizing && (
          <div className="max-h-[46vh] space-y-3 overflow-y-auto p-5 sm:p-7">
            {[
              {
                key: 'necessary',
                title: 'Nödvändiga',
                text: 'Säker session, Discord-inloggning, behörigheter och skydd mot missbruk.',
                locked: true
              },
              {
                key: 'preferences',
                title: 'Inställningar',
                text: 'Kommer ihåg exempelvis valt ljust eller mörkt tema på den här enheten.'
              },
              {
                key: 'analytics',
                title: 'Anonym statistik',
                text: 'Tillåter framtida anonym besöksstatistik. Ingen extern analystjänst är aktiv just nu.'
              },
              {
                key: 'externalMedia',
                title: 'Externa medier',
                text: 'Laddar Discord-avatarer och reservbilder från externa tjänster. Din IP-adress kan då synas för tjänsten.'
              }
            ].map((item) => (
              <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.045] p-4" key={item.key}>
                <span>
                  <span className="font-black">{item.title}</span>
                  <span className="mt-1 block text-sm leading-5 text-slate-400">{item.text}</span>
                </span>
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 accent-[#f3a087]"
                  checked={Boolean(choices[item.key])}
                  disabled={item.locked}
                  onChange={(event) => setChoices({ ...choices, [item.key]: event.target.checked })}
                />
              </label>
            ))}
            <p className="text-xs leading-5 text-slate-500">
              Discord-ID, roller och FiveM-status behandlas endast när funktionerna kräver det och styrs av vår integritetspolicy.
            </p>
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-white/10 p-5 sm:flex-row sm:justify-end sm:p-6">
          {!customizing && <button className="btn-soft sm:mr-auto" onClick={() => setCustomizing(true)}>Anpassa</button>}
          <button className="btn-soft" onClick={() => save({ necessary: true, preferences: false, analytics: false, externalMedia: false })}>Endast nödvändiga</button>
          {customizing && <button className="btn-primary" onClick={() => save(choices)}>Spara mina val</button>}
          {!customizing && <button className="btn-primary" onClick={() => save({ necessary: true, preferences: true, analytics: true, externalMedia: true })}>Acceptera alla</button>}
        </div>
      </div>
    </div>
  );
}

function Logo() {
  return (
    <div className="legacy-brand flex items-center gap-3">
      <div className="legacy-brand-mark">
        <img src="/images/legacy-logo.png" alt="Legacy Roleplay logo" />
      </div>
      <div className="legacy-wordmark">
        <div className="flex items-center gap-2">
          <p className="legacy-brand-title">LEGACY</p>
          <span className="legacy-brand-badge">V7</span>
        </div>
        <div className="legacy-brand-line" />
        <p className="legacy-brand-subtitle">Roleplay Portal</p>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="legacy-stat rounded-2xl border border-white/10 bg-white/[0.06] p-4 light:border-slate-200 light:bg-white/80">
      <p className="text-xs uppercase tracking-widest text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-black">{value}</p>
    </div>
  );
}

function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState(null);
  const questions = [
    ['Hur ansöker jag?', 'Logga in med Discord och välj Ansök. När en administratör godkänner får du vitlisterollen automatiskt.'],
    ['Behöver jag göra ett muntligt samtal?', 'Nej. Ansökan granskas och godkänns direkt genom portalen.'],
    ['Hur vet jag om jag blivit godkänd?', 'Statusen visas på hemsidan och boten skickar även ett privat Discord-meddelande.'],
    ['Varför måste jag använda serverkön?', 'Kön verifierar ditt Discord-konto och stoppar obehöriga direktanslutningar.'],
    ['Vad gör jag om hemsidan ligger nere?', 'Gå med i vår Discord-server och vänta på information i statuskanalerna. Staff kan aktivera reservärenden där vid behov.'],
    ['Var överklagar jag en varning eller avstängning?', 'Logga in på portalen och öppna Överklaganden under vitlistemenyn.']
  ];
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      {questions.map(([question, answer], index) => {
        const isOpen = openIndex === index;
        return (
          <div className={`overflow-hidden rounded-3xl border transition ${isOpen ? 'border-blue-400/35 bg-blue-500/10' : 'border-white/10 bg-white/[0.06] hover:border-blue-400/25 hover:bg-white/10'} light:border-slate-200 light:bg-white/80`} key={question}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : index)}
              className="flex min-h-20 w-full items-center justify-between gap-4 px-5 py-4 text-left font-black sm:px-6"
            >
              <span>{question}</span>
              <ChevronRight className={`shrink-0 text-blue-300 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} size={22} />
            </button>
            {isOpen && (
              <div className="border-t border-white/10 px-5 py-5 light:border-slate-200 sm:px-6">
                <p className="text-sm leading-7 text-slate-300 light:text-slate-700">{answer}</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const roleStyles = {
  headDevelopment: { label: 'HEAD OF DEVELOPMENT', className: 'role-owner' },
  owner: { label: 'ÄGARE', className: 'role-owner' },
  admin: { label: 'ADMIN', className: 'role-admin' },
  developer: { label: 'UTVECKLARE', className: 'role-developer' },
  staff: { label: 'PERSONAL', className: 'role-staff' },
  whitelisted: { label: 'VITLISTAD', className: 'role-whitelisted' },
  applicant: { label: 'SÖKANDE', className: 'role-applicant' }
};

function ProfileCard({ user, onSettings }) {
  const role = roleStyles[user?.displayRole] || roleStyles.applicant;

  return (
    <div className={`profile-card ${role.className}`}>
      <div className="profile-glow" />

      <div className="relative z-10 flex items-center gap-3">
        <PrivacyImage
          src={user?.avatarUrl}
          alt="Discord avatar"
          decoding="async"
          className="h-12 w-12 rounded-2xl border border-white/10 object-cover shadow-lg"
        />

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-black text-white light:text-slate-950">
            {user?.globalName || user?.username || 'User'}
          </p>
          <span className="role-tag">{role.label}</span>
        </div>

        <button
          type="button"
          onClick={onSettings}
          className="profile-settings"
          title="Inställningar"
          aria-label="Öppna inställningar"
        >
          <Settings size={18} />
        </button>
      </div>
    </div>
  );
}

function Sidebar({ user, application, path, navigate, open, onClose, theme, setTheme }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuQuery, setMenuQuery] = useState('');
  const searchRef = useRef(null);
  const [collapsedSections, setCollapsedSections] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('legacy-collapsed-nav') || '{}');
    } catch {
      return {};
    }
  });
  const items = useMemo(() => buildNav(user, application), [user, application]);
  const filteredItems = useMemo(() => {
    const query = menuQuery.trim().toLocaleLowerCase('sv');
    if (!query) return items;
    return items
      .map((section) => ({
        ...section,
        links: section.links.filter((item) => (
          item.label.toLocaleLowerCase('sv').includes(query)
          || section.title.toLocaleLowerCase('sv').includes(query)
        ))
      }))
      .filter((section) => section.links.length > 0);
  }, [items, menuQuery]);

  useEffect(() => {
    localStorage.setItem('legacy-collapsed-nav', JSON.stringify(collapsedSections));
  }, [collapsedSections]);

  useEffect(() => {
    const onShortcut = (event) => {
      const target = event.target;
      const editing = target instanceof HTMLInputElement
        || target instanceof HTMLTextAreaElement
        || target instanceof HTMLSelectElement
        || target?.isContentEditable;
      if (event.key === '/' && !editing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === 'Escape' && menuQuery) {
        setMenuQuery('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [menuQuery]);

  const toggleSection = (title) => {
    setCollapsedSections((current) => ({ ...current, [title]: !current[title] }));
  };

  const content = (
    <aside className="legacy-sidebar flex h-full flex-col border-r border-white/10 p-4 backdrop-blur-2xl light:border-slate-200">
      <div className="mb-7 flex items-center justify-between">
        <Logo />
        <button className="btn-soft h-10 w-10 p-0 lg:hidden" onClick={onClose}><X size={18} /></button>
      </div>

      <label className="nav-search mb-4 flex items-center gap-2 rounded-xl border border-white/10 px-3 light:border-slate-200">
        <Search size={16} className="shrink-0 text-slate-500" />
        <input
          ref={searchRef}
          type="search"
          value={menuQuery}
          onChange={(event) => setMenuQuery(event.target.value)}
          placeholder="Sök i menyn"
          aria-label="Sök i menyn"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none placeholder:text-slate-600"
        />
        {menuQuery
          ? <button type="button" onClick={() => setMenuQuery('')} className="text-slate-500 hover:text-white" aria-label="Rensa menysökning"><X size={15} /></button>
          : <kbd className="hidden rounded-md border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-500 light:border-slate-200 lg:block">/</kbd>}
      </label>

      <nav className="v5-nav flex-1 space-y-3 overflow-y-auto pr-1">
        {filteredItems.map((section) => {
          const collapsible = section.links.length > 2;
          const containsActivePage = section.links.some((item) => isNavItemActive(path, item));
          const collapsed = !menuQuery && collapsible && collapsedSections[section.title] && !containsActivePage;
          const sectionId = `nav-section-${section.title.toLocaleLowerCase('sv').replace(/[^a-z0-9åäö]+/g, '-')}`;
          return (
          <div key={section.title}>
            {collapsible ? (
              <button
                type="button"
                onClick={() => toggleSection(section.title)}
                aria-expanded={!collapsed}
                aria-controls={sectionId}
                className={`nav-section-toggle mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2 text-[10px] font-black uppercase tracking-[0.2em] transition ${collapsed ? 'text-slate-500' : 'text-slate-400 light:text-slate-600'} hover:bg-white/[0.05] hover:text-slate-200 light:hover:bg-slate-100 light:hover:text-slate-800`}
              >
                <span>{section.title}</span>
                <ChevronRight size={14} className={`nav-section-chevron ${collapsed ? '' : 'is-open'}`} />
              </button>
            ) : (
              <p className="mb-2 px-3 text-[11px] font-black uppercase tracking-[0.25em] text-slate-500">{section.title}</p>
            )}
            <div
              id={sectionId}
              className="nav-section-content"
              data-collapsed={collapsed ? 'true' : 'false'}
            >
              <div className="nav-section-inner">
                <div className="space-y-1">
                  {section.links.map((item) => {
                    const active = isNavItemActive(path, item);
                    return (
                      <button
                        key={item.href}
                        onClick={() => {
                          navigate(item.href);
                          setMenuQuery('');
                          onClose?.();
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`portal-nav-link group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-semibold transition duration-200 ${active ? 'is-active' : ''}`}
                      >
                        <span className="portal-nav-icon"><item.icon size={17} /></span>
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          );
        })}
        {filteredItems.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-sm text-slate-500 light:border-slate-200">
            Inga menyval matchar ”{menuQuery}”.
          </div>
        )}
      </nav>

      {user && <ProfileCard user={user} onSettings={() => setSettingsOpen(true)} />}

      {settingsOpen && <SettingsModal theme={theme} setTheme={setTheme} onClose={() => setSettingsOpen(false)} />}
    </aside>
  );

  return (
    <>
      <div className="fixed inset-y-0 left-0 z-40 hidden w-72 lg:block">{content}</div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Close" />
          <div className="relative h-full w-[86vw] max-w-80">{content}</div>
        </div>
      )}
    </>
  );
}

function hasPortalAccess(user) {
  return Boolean(user?.canAccessWhitelist || user?.canAccessAdmin || user?.canManageTickets || user?.canAccessDev);
}

function isApplicant(user) {
  return Boolean(user && !hasPortalAccess(user));
}

function canAccessOwnerTools(user) {
  return Boolean(
    user?.isOwner
    || user?.isHeadOfDevelopment
    || (user?.roles || []).map(String).includes(HEAD_OF_DEVELOPMENT_ROLE_ID)
  );
}

function portalPageKeyForPath(path) {
  const cleanPath = String(path || '').split('?')[0].replace(/\/+$/, '') || '/';
  if (cleanPath.startsWith('/admin/players/')) return 'staff-search';
  return PORTAL_PAGE_KEY_BY_PATH[cleanPath] || null;
}

function configuredPageAccess(user, keyOrPath) {
  const key = PORTAL_PAGE_KEY_BY_PATH[keyOrPath] ? PORTAL_PAGE_KEY_BY_PATH[keyOrPath] : keyOrPath;
  if (!key) return { canAccess: true, enabled: true, showInMenu: true };
  const access = user?.portalPageAccess?.[key];
  if (!access) return { canAccess: true, enabled: true, showInMenu: true };
  return access;
}

function canAccessConfiguredPage(user, keyOrPath) {
  return configuredPageAccess(user, keyOrPath).canAccess !== false;
}

function shouldShowConfiguredMenuLink(user, href) {
  if (href === '/admin/two-factor' && user?.twoFactorRequiredForInternalTools && !user?.hasTwoFactorEnabled) return true;
  const key = portalPageKeyForPath(href);
  if (!key) return true;
  const access = configuredPageAccess(user, key);
  return access.canAccess !== false && access.enabled !== false && access.showInMenu !== false;
}

function buildNav(user, application) {
  if (!user) return [];

  const nav = [
    {
      title: 'Spelare',
      links: [
        { label: 'Hem', href: '/dashboard', icon: Home },
        { label: 'Uppdateringar', href: '/updates', icon: Megaphone },
        { label: 'Regler', href: '/regler', icon: BookOpen }
      ]
    }
  ];

  if (isApplicant(user)) {
    nav[0].links.push({ label: 'Ansök', href: '/apply', icon: ClipboardList });
    if (application) nav[0].links.push({ label: 'Din ansökan', href: '/application', icon: FileText });
  }

  if (user.canAccessWhitelist) {
    const whitelistLinks = [
      { label: 'Serverkö', href: '/queue', icon: Clock3 },
      { label: 'Lagbok', href: '/lagbok', icon: Shield },
      { label: 'Kortkommandon', href: '/kortkommandon', icon: Command }
    ];

    whitelistLinks.push({ label: 'Mina ärenden', href: '/tickets', icon: Ticket });
    whitelistLinks.push({ label: 'Överklaganden', href: '/appeals', icon: Shield });

    nav.push({
      title: 'Vitlista',
      links: whitelistLinks
    });
  }

  if (user.twoFactorRequiredForInternalTools && !user.hasTwoFactorEnabled) {
    nav.push({
      title: 'Säkerhet',
      links: [
        { label: 'Aktivera tvåfaktor', href: '/admin/two-factor', icon: BadgeCheck }
      ]
    });
    return nav
      .map((section) => ({
        ...section,
        links: section.links.filter((link) => shouldShowConfiguredMenuLink(user, link.href))
      }))
      .filter((section) => section.links.length > 0);
  }

  if (canAccessOwnerTools(user)) {
    nav.push({
      title: 'Owner',
      links: [
        { label: 'Gitea-devkonton', href: '/admin/owner-gitea', icon: GitBranch },
        { label: 'Discord-bot config', href: '/admin/owner-discord-bot', icon: Bot },
        { label: 'Roll & behörigheter', href: '/admin/owner-roles', icon: Shield },
        { label: 'Säkerhet', href: '/admin/owner-security', icon: BadgeCheck },
        { label: 'Portalinställningar', href: '/admin/owner-portal-settings', icon: Settings },
        { label: 'Testcenter', href: '/admin/owner-tests', icon: Wrench }
      ]
    });
  }

  if (user.canManageTickets && !user.canAccessAdmin && !user.canAccessDev) {
    nav.push({
      title: 'Personal',
      links: [
        { label: 'Administrationspanel', href: '/admin', icon: LayoutDashboard, exact: true },
        { label: 'Global sökning', href: '/admin/search', icon: Search },
        { label: 'Spelrapporter', href: '/admin/reports', icon: MessageSquare },
        { label: 'Överklaganden', href: '/admin/appeals', icon: Shield },
        { label: 'Ansökningshistorik', href: '/admin/application-history', icon: FileText },
        { label: 'Tvåfaktor', href: '/admin/two-factor', icon: BadgeCheck },
        { label: 'Personalanteckningar', href: '/admin/staff-notes', icon: StickyNote },
        { label: 'Supportfrågor', href: '/admin/tickets/questions', icon: MessageSquare },
        { label: 'Spelarrapporter', href: '/admin/tickets/reports', icon: AlertTriangle }
      ]
    });
  }

  if (user.canAccessDev) {
    nav.push({
      title: 'Utveckling',
      links: [
        { label: 'Buggärenden', href: '/admin/dev-tickets', icon: Bug },
        { label: 'Utvecklaruppgifter', href: '/admin/dev-todo', icon: ClipboardList },
        { label: 'Gitea', href: '/admin/dev-gitea', icon: GitBranch },
        { label: 'Dev-installer', href: '/admin/dev-installer', icon: Download },
        user.canAccessFivemConfigs && { label: 'FiveM configs', href: '/admin/dev-fivem-configs', icon: Server },
        { label: 'Ändringslogg', href: '/admin/dev-changelog', icon: FileText },
        { label: 'Utvecklaranteckningar', href: '/admin/dev-notes', icon: PenLine },
        { label: 'Livekarta', href: '/admin/dev-live-map', icon: MapPinned },
        { label: 'Databasbackup', href: '/admin/dev-backups', icon: Server },
        { label: 'Aktiva sessioner', href: '/admin/dev-sessions', icon: Users },
        { label: 'Auditlogg', href: '/admin/dev-audit-log', icon: FileText },
        { label: 'Systemstatus', href: '/admin/dev-system-status', icon: Activity },
        { label: 'Underhållsläge', href: '/admin/maintenance', icon: Wrench }
      ].filter(Boolean)
    });
  }

  if (user.canAccessAdmin) {
    nav.push({
      title: 'Administration',
      links: [
        { label: 'Administrationspanel', href: '/admin', icon: LayoutDashboard, exact: true },
        { label: 'Global sökning', href: '/admin/search', icon: Search },
        { label: 'Spelrapporter', href: '/admin/reports', icon: MessageSquare },
        { label: 'Överklaganden', href: '/admin/appeals', icon: Shield },
        { label: 'Ban review', href: '/admin/ban-reviews', icon: Shield },
        { label: 'Personalanteckningar', href: '/admin/staff-notes', icon: StickyNote },
        { label: 'Ansökningar', href: '/admin/applications', icon: Users },
        { label: 'Ansökningshistorik', href: '/admin/application-history', icon: FileText },
        { label: 'Supportfrågor', href: '/admin/tickets/questions', icon: MessageSquare },
        { label: 'Spelarrapporter', href: '/admin/tickets/reports', icon: AlertTriangle },
        { label: 'Stängda ärenden', href: '/admin/closed-tickets', icon: FileText },
        { label: 'Innehåll', href: '/admin/content', icon: PenLine },
        { label: 'Annonseringar', href: '/admin/announcements', icon: Megaphone },
        { label: 'Personallogg', href: '/admin/staff-activity', icon: ClipboardList },
        { label: 'IP-blockeringar', href: '/admin/ip-bans', icon: Shield },
        { label: 'Tvåfaktor', href: '/admin/two-factor', icon: BadgeCheck }
      ]
    });
  }

  return nav
    .map((section) => ({
      ...section,
      links: section.links.filter((link) => shouldShowConfiguredMenuLink(user, link.href))
    }))
    .filter((section) => section.links.length > 0);
}

function MobileBottomNav({ user, application, path, navigate, menuOpen, onOpenMenu }) {
  const [openReports, setOpenReports] = useState(0);
  const internalToolsUnlocked = !user?.twoFactorRequiredForInternalTools || user?.hasTwoFactorEnabled;
  const allLinks = useMemo(
    () => buildNav(user, application).flatMap((section) => section.links),
    [user, application]
  );
  useEffect(() => {
    if (!user.canManageTickets || !internalToolsUnlocked) return undefined;
    let active = true;
    const load = async () => {
      if (document.visibilityState === 'hidden' || !window.matchMedia('(max-width: 1023px)').matches) return;
      try {
        const data = await api('/api/staff/reports?status=open');
        if (active) setOpenReports((data.reports || []).filter((report) => report.status !== 'closed').length);
      } catch {
        // Behåll senaste antalet tills nästa lyckade uppdatering.
      }
    };
    void load();
    const timer = window.setInterval(load, 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user.canManageTickets, internalToolsUnlocked]);

  const preferredPaths = user.canManageTickets && !internalToolsUnlocked
    ? ['/dashboard', '/admin/two-factor']
    : user.canManageTickets
      ? ['/dashboard', '/admin/search', '/admin/reports']
      : isApplicant(user)
        ? ['/dashboard', application ? '/application' : '/apply', '/updates']
        : ['/dashboard', '/queue', '/tickets', '/appeals'];
  const quickLinks = preferredPaths
    .map((href) => allLinks.find((item) => item.href === href))
    .filter(Boolean)
    .filter((item, index, links) => links.findIndex((entry) => entry.href === item.href) === index)
    .slice(0, 3);

  return (
    <nav className="mobile-bottom-nav fixed inset-x-3 bottom-3 z-40 grid lg:hidden" aria-label="Snabbmeny">
      {quickLinks.map((item) => {
        const active = isNavItemActive(path, item);
        return (
          <button
            type="button"
            key={item.href}
            onClick={() => navigate(item.href)}
            className={`mobile-bottom-link ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <span className="relative">
              <item.icon size={19} />
              {item.href === '/admin/reports' && openReports > 0 && (
                <span className="mobile-nav-badge">{Math.min(openReports, 99)}</span>
              )}
            </span>
            <span>{item.label === 'Global sökning' ? 'Sök' : item.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenMenu}
        className={`mobile-bottom-link ${menuOpen ? 'is-active' : ''}`}
        aria-label="Öppna hela menyn"
      >
        <Menu size={19} />
        <span>Meny</span>
      </button>
    </nav>
  );
}

function MobileHeader({ user, navigate, notifications, onOpen }) {
  return (
    <div className="legacy-mobile-header sticky top-0 z-30 flex items-center justify-between border-b border-white/10 px-4 py-3 backdrop-blur-xl light:border-slate-200 lg:hidden">
      <button className="btn-soft h-11 w-11 p-0" onClick={onOpen}><Menu size={20} /></button>
      <Logo />
      {user?.canManageTickets
        ? <NotificationCenter navigate={navigate} notifications={notifications} />
        : user
          ? <PrivacyImage src={user.avatarUrl} alt="" decoding="async" className="h-10 w-10 rounded-2xl" />
          : <div className="h-10 w-10" />}
    </div>
  );
}

function NotificationCenter({ navigate, notifications }) {
  const [open, setOpen] = useState(false);
  const data = notifications?.data || { notifications: [], unread: 0 };

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && data.unread > 0) {
      await notifications.markAllRead();
    }
  };

  const goTo = (notification) => {
    setOpen(false);
    if (notification.href) navigate(notification.href);
  };

  return (
    <div className="relative">
      <button type="button" className="btn-soft relative h-11 w-11 p-0" onClick={toggle} aria-label="Öppna notiser">
        <Bell size={19} />
        {data.unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-black text-white">
            {Math.min(data.unread, 99)}
          </span>
        )}
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-[-1] cursor-default" onClick={() => setOpen(false)} aria-label="Stäng notiser" />
          <div className="absolute right-0 top-14 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-white/10 bg-[#0b1c27] shadow-2xl light:border-slate-200 light:bg-white">
            <div className="border-b border-white/10 px-4 py-3 light:border-slate-200">
              <h2 className="font-black">Notiser</h2>
              <p className="text-xs text-slate-500">Rapporter, ärenden och ansökningar</p>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {data.notifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  onClick={() => goTo(notification)}
                  className={`w-full rounded-xl p-3 text-left transition hover:bg-white/10 ${notification.is_read ? '' : 'bg-blue-500/10'}`}
                >
                  <p className="text-sm font-black">{notification.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">{notification.body}</p>
                  <p className="mt-2 text-[10px] uppercase tracking-wider text-slate-500">{formatDate(notification.created_at)}</p>
                </button>
              ))}
              {!data.notifications.length && <p className="p-5 text-center text-sm text-slate-400">Inga notiser ännu.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function SettingsModal({ theme, setTheme, onClose }) {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="card relative w-full max-w-md">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-black">Inställningar</h2>
          <button className="btn-soft h-10 w-10 p-0" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="mb-3 text-sm font-bold text-slate-400">Tema</p>
        <div className="grid grid-cols-3 gap-2">
          {[
            ['auto', Sparkles, 'Automatiskt'],
            ['dark', Moon, 'Mörkt'],
            ['light', Sun, 'Ljust']
          ].map(([value, Icon, label]) => (
            <button key={value} onClick={() => setTheme(value)} className={`rounded-2xl border p-4 text-sm font-bold transition ${theme === value ? 'border-blue-400 bg-blue-500 text-white' : 'border-white/10 bg-white/10 hover:bg-white/15 light:border-slate-200 light:bg-slate-50'}`}>
              <Icon className="mx-auto mb-2" size={18} />
              {label}
            </button>
          ))}
        </div>
        <a className="btn-soft mt-5 w-full" href="/logout"><LogOut size={18} /> Logga ut</a>
      </div>
    </div>
  );
}

function NeedLogin() {
  return (
    <div className="grid min-h-[70vh] place-items-center">
      <div className="card max-w-lg text-center">
        <UserRound className="mx-auto mb-4 text-blue-300" size={42} />
        <h1 className="text-3xl font-black">Logga in först</h1>
        <p className="mt-3 text-slate-400">Du behöver Discord-login för att använda Legacy Portal.</p>
        <a className="btn-primary mt-6" href="/auth/discord"><LogIn size={18} /> Logga in med Discord</a>
      </div>
    </div>
  );
}

function Dashboard({ user, application, home, navigate }) {
  const server = home?.server || {};
  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <div className="card v7-dashboard-hero overflow-hidden">
          <div className="relative z-10">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <span className="v7-kicker rounded-full bg-blue-500/15 px-3 py-1 text-sm font-bold text-blue-300 light:text-blue-700">Legacy Portal V7</span>
              {user.canAccessWhitelist ? <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-sm font-bold text-emerald-300 light:text-emerald-700">{roleStyles[user.displayRole]?.label || 'VITLISTAD'}</span> : <span className="rounded-full bg-amber-500/15 px-3 py-1 text-sm font-bold text-amber-300 light:text-amber-700">Inte vitlistad</span>}
            </div>
            <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Välkommen, {user.globalName || user.username}</h1>
            <p className="mt-4 max-w-2xl text-slate-400 light:text-slate-600">
              Här ser du status, uppdateringar, ärenden och allt du behöver för att spela på Legacy.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {isApplicant(user) && <button className="btn-primary" onClick={() => navigate('/apply')}><ClipboardList size={18} /> Ansök</button>}
              {user.canAccessWhitelist && <button className="btn-primary" onClick={() => navigate('/tickets')}><Ticket size={18} /> Skapa ärende</button>}
              <button className="btn-soft" onClick={() => navigate('/regler')}><BookOpen size={18} /> Regler</button>
            </div>
          </div>
        </div>

        <div className="card v7-server-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-400">Serverstatus</p>
              <h2 className="text-2xl font-black">{server.online ? 'Ansluten' : 'Frånkopplad'}</h2>
            </div>
            <Server className={server.online ? 'text-emerald-300' : 'text-red-300'} size={34} />
          </div>
          <div className="v7-progress-panel mt-5 rounded-2xl bg-black/20 p-4 light:bg-slate-100">
            <div className="mb-2 flex justify-between text-sm font-bold">
              <span>Anslutna spelare</span>
              <span>{server.players || 0}/{server.maxPlayers || 0}</span>
            </div>
            <div className="h-3 rounded-full bg-white/10 light:bg-slate-200">
              <div className="h-3 rounded-full bg-blue-500" style={{ width: `${Math.min(100, ((server.players || 0) / Math.max(1, server.maxPlayers || 1)) * 100)}%` }} />
            </div>
          </div>
        </div>
      </div>

      {isApplicant(user) && <ApplicationCard application={application} navigate={navigate} />}

      <div>
        <HomeAnnouncements announcements={home?.announcements || []} />
      </div>
    </div>
  );
}

function ApplicationCard({ application, navigate }) {
  return (
    <div className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-slate-500">Ansökan</p>
        <h2 className="mt-1 text-2xl font-black">{application ? statusLabels[application.status] || application.status : 'Du har inte ansökt än'}</h2>
        <p className="mt-2 text-slate-400">{application ? 'Du kan följa din ansökan här.' : 'Skicka in en whitelist-ansökan för att kunna gå vidare.'}</p>
      </div>
      <button className="btn-primary" onClick={() => navigate(application ? '/application' : '/apply')}>{application ? 'Visa ansökan' : 'Ansök nu'}</button>
    </div>
  );
}

function AnnouncementCard({ item }) {
  return (
    <article className="v7-announcement-card overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] light:border-slate-200 light:bg-slate-50">
      {item.image_url && (
        <PrivacyImage
          src={item.image_url}
          alt={item.title}
          loading="lazy"
          decoding="async"
          className="aspect-[16/7] w-full object-cover"
        />
      )}
      <div className="p-4 sm:p-5">
        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-300">
          {item.kind === 'announcement' ? 'Annonsering' : 'Uppdatering'}
        </span>
        <h2 className="text-lg font-black">{item.title}</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-400 light:text-slate-600">{item.body}</p>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">{formatDate(item.created_at)}</p>
      </div>
    </article>
  );
}

function HomeAnnouncements({ announcements, showAllLink = false }) {
  return (
    <div className="card v7-feed-card" id="announcements">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Megaphone className="text-blue-300" />
          <h2 className="text-2xl font-black">Uppdateringar</h2>
        </div>
        {showAllLink && <a className="text-sm font-bold text-blue-300 hover:text-blue-200" href="/updates">Visa alla</a>}
      </div>
      <div className="space-y-3">
        {announcements.length === 0 && <p className="text-slate-400">Inga uppdateringar än.</p>}
        {announcements.map((item) => <AnnouncementCard item={item} key={item.id} />)}
      </div>
    </div>
  );
}

function ApplyPage({ user, refresh, navigate }) {
  const [form, setForm] = useState({ characterName: '', age: '', experience: '', whyJoin: '', characterStory: '', rulesAnswer: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!isApplicant(user)) {
    return <AccessCard title="Ansökan är inte tillgänglig" text="Ansökan visas bara för användare utan vitliste-, personal-, administratörs- eller utvecklarroll." />;
  }

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api('/api/applications', { method: 'POST', body: JSON.stringify(form) });
      await refresh();
      navigate('/application');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Vitlista</p>
        <h1 className="mt-2 text-4xl font-black">Ansök till Legacy</h1>
        <p className="mt-3 text-slate-400">Fyll i ansökan noggrant. Administratörer kan godkänna eller neka direkt i administrationspanelen.</p>
      </div>
      <form onSubmit={submit} className="card space-y-5">
        {error && <ErrorBox message={error} />}
        <Field label="Karaktärsnamn" value={form.characterName} onChange={(v) => setForm({ ...form, characterName: v })} />
        <Field label="Ålder" value={form.age} onChange={(v) => setForm({ ...form, age: v })} />
        <TextArea label="Tidigare RP-erfarenhet" value={form.experience} onChange={(v) => setForm({ ...form, experience: v })} />
        <TextArea label="Varför vill du spela på Legacy?" value={form.whyJoin} onChange={(v) => setForm({ ...form, whyJoin: v })} required />
        <TextArea label="Karaktärens bakgrund/story" value={form.characterStory} onChange={(v) => setForm({ ...form, characterStory: v })} required />
        <TextArea label="Beskriv hur du tolkar seriöst roleplay" value={form.rulesAnswer} onChange={(v) => setForm({ ...form, rulesAnswer: v })} />
        <LoadingButton loading={saving} loadingText="Skickar ansökan..." className="btn-primary w-full sm:w-auto">Skicka ansökan</LoadingButton>
      </form>
    </div>
  );
}

function MyApplication() {
  const [state, setState] = useState({ loading: true, application: null });
  useEffect(() => {
    api('/api/application/my').then((data) => setState({ loading: false, application: data.application })).catch(() => setState({ loading: false, application: null }));
  }, []);
  if (state.loading) return <LoadingCard />;
  if (!state.application) return <AccessCard title="Ingen ansökan" text="Du har ingen ansökan ännu." />;
  const app = state.application;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Din ansökan</p>
        <h1 className="mt-2 text-4xl font-black">{statusLabels[app.status] || app.status}</h1>
      </div>
      <div className="card space-y-4">
        <Info title="Karaktär" value={app.character_name} />
        <Info title="Erfarenhet" value={app.experience} />
        <Info title="Varför Legacy" value={app.why_join} />
        <Info title="Berättelse" value={app.character_story} />
        {app.admin_note && <Info title="Administratörens kommentar" value={app.admin_note} />}
      </div>
    </div>
  );
}

function ContentPage({ slug, requiresWhitelist, user }) {
  const [state, setState] = useState({ loading: true, page: null });
  useEffect(() => {
    api(`/api/pages/${slug}`).then((data) => setState({ loading: false, page: data.page })).catch(() => setState({ loading: false, page: null }));
  }, [slug]);

  if (requiresWhitelist && !user.canAccessWhitelist) return <AccessCard title="Vitlista krävs" text="Den här sidan visas bara för vitlistade spelare och rätt roller." />;
  if (state.loading) return <LoadingCard />;
  if (!state.page) return <AccessCard title="Sidan hittades inte" text="En administratör behöver skapa innehållet." />;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Legacy</p>
        <h1 className="mt-2 text-4xl font-black">{state.page.title}</h1>
      </div>
      <div className="card prose-content" dangerouslySetInnerHTML={{ __html: state.page.content }} />
    </div>
  );
}

function TicketsPage({ user, navigate, endpoint = '/api/tickets', title = 'Ärenden', subtitle = 'Ställ frågor, rapportera buggar eller rapportera spelare.', allowCreate = true }) {
  const [tickets, setTickets] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [query, setQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState('all');

  const load = () => api(endpoint).then((data) => setTickets(data.tickets));
  useEffect(() => { load(); }, []);

  if (!user.canAccessWhitelist) return <AccessCard title="Vitlista krävs" text="Ärenden är endast för vitlistade spelare och rätt roller." />;
  const normalizedQuery = query.trim().toLocaleLowerCase('sv').replace(/^#/, '');
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const matchesQuickFilter = (ticket) => {
    if (quickFilter === 'unclaimed') return !ticket.claimant;
    if (quickFilter === 'mine') return Number(ticket.claimant?.id || 0) === Number(user.id);
    if (quickFilter === 'today') return new Date(ticket.created_at || ticket.updated_at || 0).getTime() >= todayStart.getTime();
    return true;
  };
  const quickFilters = [
    ['all', 'Alla', tickets.length],
    ['unclaimed', 'Oclaimade', tickets.filter((ticket) => !ticket.claimant).length],
    ['mine', 'Mina claimade', tickets.filter((ticket) => Number(ticket.claimant?.id || 0) === Number(user.id)).length],
    ['today', 'Nya idag', tickets.filter((ticket) => new Date(ticket.created_at || ticket.updated_at || 0).getTime() >= todayStart.getTime()).length]
  ];
  const visibleTickets = tickets.filter(matchesQuickFilter).filter((ticket) => !normalizedQuery || [
    ticket.id,
    ticket.title,
    ticket.global_name,
    ticket.username,
    categoryLabels[ticket.category]
  ].some((value) => String(value || '').toLocaleLowerCase('sv').includes(normalizedQuery)));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Support</p>
          <h1 className="mt-2 text-4xl font-black">{title}</h1>
          <p className="mt-2 text-slate-400">{subtitle}</p>
        </div>
        {allowCreate && <button className="btn-primary" onClick={() => setShowCreate(true)}><Ticket size={18} /> Nytt ärende</button>}
      </div>

      {showCreate && <CreateTicket onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); load(); }} />}

      {(user.canManageTickets || user.canAccessDev) && (
        <div className="card p-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {quickFilters.map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setQuickFilter(key)}
                className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition ${
                  quickFilter === key
                    ? 'border-cyan-300/50 bg-cyan-500/15 text-white'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/20 hover:text-white'
                }`}
              >
                <span className="block text-sm font-black">{label}</span>
                <span className="mt-0.5 block text-xs font-bold text-slate-500">{count} ärenden</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card p-3">
        <div className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 light:bg-slate-50">
          <Search size={19} className="shrink-0 text-slate-500" />
          <input
            type="search"
            className="w-full bg-transparent py-3 outline-none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Sök ärendenummer, titel eller spelare..."
          />
          {query && <button type="button" onClick={() => setQuery('')} className="text-slate-500 hover:text-white"><X size={17} /></button>}
        </div>
      </div>

      <div className="grid gap-3">
        {visibleTickets.length === 0 && <div className="card text-slate-400">{query ? 'Inga ärenden matchar sökningen.' : 'Inga ärenden ännu.'}</div>}
        {visibleTickets.map((ticket) => (
          <button key={ticket.id} onClick={() => navigate(`/tickets/${ticket.id}`)} className="card text-left transition hover:-translate-y-0.5 hover:border-blue-400/40">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-blue-300">
                  <span>#{ticket.id}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-black ${
                    ticket.category === 'player_report'
                      ? 'bg-amber-500/15 text-amber-300'
                      : ticket.category === 'bug'
                      ? 'bg-red-500/15 text-red-300'
                      : 'bg-blue-500/15 text-blue-300'
                  }`}>
                    {categoryLabels[ticket.category] || ticket.category}
                  </span>
                </p>
                <h2 className="mt-1 text-xl font-black">{ticket.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{formatDate(ticket.updated_at || ticket.created_at)}</p>
                {ticket.claimant && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 px-2.5 py-1 text-xs font-black text-cyan-300">
                    <BadgeCheck size={13} /> Claimad av {ticket.claimant.global_name || ticket.claimant.username}
                  </p>
                )}
              </div>
              <span className={`w-fit rounded-full px-3 py-1 text-sm font-bold ${ticket.status === 'open' ? 'bg-emerald-500/15 text-emerald-300 light:text-emerald-700' : 'bg-slate-500/15 text-slate-300 light:text-slate-700'}`}>{statusLabels[ticket.status]}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function ClosedTicketsArchive({ navigate }) {
  const [query, setQuery] = useState('');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      api(`/api/admin/tickets/closed?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
        .then((data) => {
          setTickets(data.tickets || []);
          setError('');
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setError(err.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Administration · Arkiv</p>
        <h1 className="mt-2 text-4xl font-black">Stängda ärenden</h1>
        <p className="mt-2 text-slate-400">Permanent sökbart arkiv för stängda personalärenden. Endast admin och högre har åtkomst.</p>
      </div>
      {error && <ErrorBox message={error} />}
      <div className="card p-3">
        <div className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 light:bg-slate-50">
          <Search size={19} className="text-slate-500" />
          <input
            autoFocus
            type="search"
            className="w-full bg-transparent py-3 outline-none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Sök #nummer, titel, Discord-ID eller spelare..."
          />
        </div>
      </div>
      {loading ? <LoadingCard /> : (
        <div className="grid gap-3">
          {tickets.map((ticket) => (
            <button key={ticket.id} onClick={() => navigate(`/tickets/${ticket.id}`)} className="card text-left transition hover:border-blue-400/40">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="flex flex-wrap items-center gap-2 text-sm font-black text-blue-300">
                    <span>#{ticket.id}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-black ${
                      ticket.category === 'player_report'
                        ? 'bg-amber-500/15 text-amber-300'
                        : ticket.category === 'bug'
                        ? 'bg-red-500/15 text-red-300'
                        : 'bg-blue-500/15 text-blue-300'
                    }`}>
                      {categoryLabels[ticket.category] || ticket.category}
                    </span>
                  </p>
                  <h2 className="mt-1 text-xl font-black">{ticket.title}</h2>
                  <p className="mt-1 text-sm text-slate-500">{ticket.global_name || ticket.username} · Stängd {formatDate(ticket.updated_at)}</p>
                  {ticket.claimant && <p className="mt-2 text-xs font-bold text-cyan-300">Ansvarig: {ticket.claimant.global_name || ticket.claimant.username}</p>}
                </div>
                <span className="rounded-full bg-slate-500/15 px-3 py-1 text-sm font-bold text-slate-300">Stängd</span>
              </div>
            </button>
          ))}
          {!tickets.length && <div className="card text-slate-400">Inga stängda ärenden hittades.</div>}
        </div>
      )}
    </div>
  );
}

function CreateTicket({ onClose, onCreated }) {
  const [form, setForm] = useState({ category: 'question', title: '', message: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      await api('/api/tickets', { method: 'POST', body: JSON.stringify(form) });
      onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-black">Nytt ärende</h2>
        <button className="btn-soft h-10 w-10 p-0" onClick={onClose}><X size={18} /></button>
      </div>
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <label className="block">
          <span className="label">Kategori</span>
          <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option value="question">Supportfråga</option>
            <option value="bug">Bugg</option>
            <option value="player_report">Rapportera spelare</option>
          </select>
        </label>
        <Field label="Titel" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
        <TextArea label="Meddelande" value={form.message} onChange={(v) => setForm({ ...form, message: v })} />
        <LoadingButton loading={saving} loadingText="Skickar ärende..." className="btn-primary"><Send size={18} /> Skicka ärende</LoadingButton>
      </form>
    </div>
  );
}

function OwnerTestsPage({ user, navigate }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const ticketTests = [
    {
      key: 'question',
      label: 'Skapa test: supportfråga',
      title: 'Supportfråga',
      description: 'Skapar en fråga/support-ticket som ska synas under Staff → Supportfrågor.',
      href: '/admin/tickets/questions',
      tone: 'blue'
    },
    {
      key: 'player_report',
      label: 'Skapa test: spelarrapport',
      title: 'Spelarrapport',
      description: 'Skapar ett staffärende för rapportflödet, claim och stängning.',
      href: '/admin/tickets/reports',
      tone: 'amber'
    },
    {
      key: 'bug',
      label: 'Skapa test: dev-ticket',
      title: 'Bugg / dev',
      description: 'Skapar ett utvecklarärende som ska synas under Utveckling → Buggärenden.',
      href: '/admin/dev-tickets',
      tone: 'red'
    }
  ];

  const createTicketTest = async (category) => {
    if (busy) return;
    setBusy(category);
    setError('');
    setNotice('');
    try {
      const result = await api('/api/tickets/test', {
        method: 'POST',
        body: JSON.stringify({ category })
      });
      const target = ticketTests.find((item) => item.key === category);
      const routeLabel = category === 'bug'
        ? 'Utveckling → Buggärenden'
        : category === 'player_report'
        ? 'Staff → Spelarrapporter'
        : 'Staff → Supportfrågor';
      setNotice(`Testärende #${result.id} skapades och skickades till ${routeLabel}.`);
      if (target?.href) navigate(target.href);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-cyan-300">Owner · Test</p>
        <h1 className="mt-2 text-4xl font-black">Testcenter</h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Skapa kontrollerade testärenden för webbsidans ticketflöde. Alla testärenden får <span className="font-black text-slate-200">[TEST]</span> i titeln och använder samma notiser, listor och webhooks som riktiga ärenden.
        </p>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}

      <div className="grid gap-4 md:grid-cols-3">
        {ticketTests.map((item) => (
          <div
            key={item.key}
            className={`card border ${
              item.tone === 'red'
                ? 'border-red-400/25 bg-red-500/5'
                : item.tone === 'amber'
                ? 'border-amber-400/25 bg-amber-500/5'
                : 'border-blue-400/25 bg-blue-500/5'
            }`}
          >
            <div className="flex h-full flex-col">
              <div className="flex items-center gap-3">
                <span className={`grid h-11 w-11 place-items-center rounded-2xl ${
                  item.tone === 'red'
                    ? 'bg-red-500/15 text-red-200'
                    : item.tone === 'amber'
                    ? 'bg-amber-500/15 text-amber-200'
                    : 'bg-blue-500/15 text-blue-200'
                }`}>
                  <Ticket size={22} />
                </span>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-slate-500">Ticket-test</p>
                  <h2 className="text-xl font-black">{item.title}</h2>
                </div>
              </div>
              <p className="mt-4 flex-1 text-sm text-slate-400">{item.description}</p>
              <div className="mt-5 grid gap-2">
                <LoadingButton
                  className="btn-primary w-full justify-center"
                  loading={busy === item.key}
                  loadingText="Skapar test..."
                  disabled={Boolean(busy)}
                  onClick={() => createTicketTest(item.key)}
                >
                  <Sparkles size={17} /> {item.label}
                </LoadingButton>
                <button type="button" className="btn-soft w-full justify-center" onClick={() => navigate(item.href)}>
                  Öppna lista
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card border-white/10 bg-white/[0.03]">
        <h2 className="text-xl font-black">Vad ska testas efter knappen?</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {[
            'Notiscenter visar rätt målgrupp.',
            'Discord-webhook skickas till rätt kanal.',
            'Staff kan claima personalärenden.',
            'Admin kan lägga till fler ansvariga.',
            'Dev-ticket kan bli todo från ticket.',
            'Stängning och arkiv fungerar.'
          ].map((item) => (
            <div key={item} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-sm font-semibold text-slate-300">
              {item}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TicketDetail({ ticketId, user, navigate }) {
  const [state, setState] = useState({ loading: true, ticket: null, messages: [], linkedTask: null, staffAssignments: [] });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [todoBusy, setTodoBusy] = useState(false);
  const [todoCreateOpen, setTodoCreateOpen] = useState(false);
  const [todoDevelopers, setTodoDevelopers] = useState([]);
  const [todoAssigneeIds, setTodoAssigneeIds] = useState([]);
  const [todoPriority, setTodoPriority] = useState('normal');
  const [todoScriptName, setTodoScriptName] = useState('');
  const [todoScriptPath, setTodoScriptPath] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [staffManageOpen, setStaffManageOpen] = useState(false);
  const [assignableStaff, setAssignableStaff] = useState([]);
  const [selectedStaffIds, setSelectedStaffIds] = useState([]);

  const load = () => api(`/api/tickets/${ticketId}`).then((data) => setState({
    loading: false,
    ticket: data.ticket,
    messages: data.messages,
    linkedTask: data.linkedTask || null,
    staffAssignments: data.staffAssignments || []
  }));
  useEffect(() => { load().catch(() => setState({ loading: false, ticket: null, messages: [], linkedTask: null, staffAssignments: [] })); }, [ticketId]);

  const send = async (e) => {
    e.preventDefault();
    if (sending) return;
    setError('');
    setSending(true);
    try {
      await api(`/api/tickets/${ticketId}/messages`, { method: 'POST', body: JSON.stringify({ message }) });
      setMessage('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const setStatus = async (status) => {
    if (statusBusy) return;
    setStatusBusy(true);
    setError('');
    try {
      await api(`/api/tickets/${ticketId}/status`, { method: 'POST', body: JSON.stringify({ status }) });
      if (status === 'closed' && !user.canAccessAdmin && state.ticket.category !== 'bug') {
        navigate('/admin/tickets');
        return;
      }
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setStatusBusy(false);
    }
  };

  const createTodo = async () => {
    if (todoBusy) return;
    setTodoBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/api/dev/tasks/from-ticket/${ticketId}`, {
        method: 'POST',
        body: JSON.stringify({
          assignee_ids: todoAssigneeIds,
          priority: todoPriority,
          script_name: todoScriptName,
          script_path: todoScriptPath
        })
      });
      setNotice(result.dmFailures?.length
        ? `Todo #${result.task.id} skapades, men DM kunde inte skickas till: ${result.dmFailures.map((item) => item.name).join(', ')}.`
        : `Todo #${result.task.id} skapades, länkades och ansvariga fick DM.`);
      setTodoCreateOpen(false);
      setTodoScriptName('');
      setTodoScriptPath('');
      await load();
    } catch (err) {
      setError(err.message);
      await load().catch(() => {});
    } finally {
      setTodoBusy(false);
    }
  };

  const openTodoCreate = async () => {
    setTodoCreateOpen(true);
    setError('');
    try {
      const data = await api('/api/dev/users');
      setTodoDevelopers(data.users || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const claimTicket = async () => {
    if (claimBusy) return;
    setClaimBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/api/staff/tickets/${ticketId}/claim`, {
        method: 'POST',
        body: '{}'
      });
      setNotice('Du har claimat ärendet.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setClaimBusy(false);
    }
  };

  const openStaffManager = async () => {
    setStaffManageOpen(true);
    setError('');
    setSelectedStaffIds(state.staffAssignments.filter((item) => !item.is_claimant).map((item) => Number(item.user_id)));
    try {
      const data = await api('/api/staff/ticket-assignees');
      setAssignableStaff(data.users || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const saveStaffAssignments = async () => {
    if (claimBusy) return;
    setClaimBusy(true);
    setError('');
    try {
      await api(`/api/staff/tickets/${ticketId}/assignees`, {
        method: 'PUT',
        body: JSON.stringify({ userIds: selectedStaffIds })
      });
      setStaffManageOpen(false);
      setNotice('Ansvariga personalmedlemmar uppdaterades.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setClaimBusy(false);
    }
  };

  if (state.loading) return <LoadingCard />;
  if (!state.ticket) return <AccessCard title="Ärendet hittades inte" text="Det finns inte eller du saknar åtkomst." />;
  const claimant = state.staffAssignments.find((item) => Boolean(item.is_claimant));
  const canManageStaffAssignments = claimant && (
    Number(claimant.user_id) === Number(user.id) || user.canAccessAdmin
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-bold text-blue-300">Ärende #{state.ticket.id} · {categoryLabels[state.ticket.category]}</p>
            <h1 className="mt-2 text-3xl font-black">{state.ticket.title}</h1>
            <p className="mt-2 text-sm text-slate-500">Skapad {formatDate(state.ticket.created_at)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-white/10 px-3 py-2 text-sm font-bold light:bg-slate-100">{statusLabels[state.ticket.status]}</span>
            {user.canAccessDev && state.ticket.category === 'bug' && (
              state.linkedTask
                ? (
                  <button className="btn-soft" onClick={() => navigate(`/admin/dev-todo?task=${state.linkedTask.id}`)}>
                    <ClipboardList size={18} /> Öppna todo #{state.linkedTask.id}
                  </button>
                )
                : (
                  <button className="btn-primary" onClick={openTodoCreate}>
                    <ClipboardList size={18} /> Skapa todo
                  </button>
                )
            )}
            {user.canManageTickets && <LoadingButton loading={statusBusy} loadingText="Sparar..." className="btn-soft" onClick={() => setStatus(state.ticket.status === 'open' ? 'closed' : 'open')}>{state.ticket.status === 'open' ? 'Stäng' : 'Öppna'}</LoadingButton>}
          </div>
        </div>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}
      {user.canManageTickets && state.ticket.category !== 'bug' && (
        <div className="card space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-cyan-300">Personalansvar</p>
              <h2 className="mt-1 text-xl font-black">
                {claimant ? `Claimad av ${claimant.global_name || claimant.username}` : 'Inte claimad'}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {claimant ? `${state.staffAssignments.length} ansvariga på ärendet.` : 'Claima ärendet innan fler staff/admin läggs till.'}
              </p>
            </div>
            {!claimant ? (
              <LoadingButton className="btn-primary shrink-0" loading={claimBusy} loadingText="Claimar..." onClick={claimTicket}>
                <BadgeCheck size={18} /> Claima ticket
              </LoadingButton>
            ) : canManageStaffAssignments ? (
              <button className="btn-soft shrink-0" onClick={openStaffManager}>
                <Users size={18} /> Hantera ansvariga
              </button>
            ) : null}
          </div>
          {state.staffAssignments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {state.staffAssignments.map((person) => (
                <span
                  key={person.user_id}
                  className={`rounded-full px-3 py-1.5 text-xs font-black ${
                    person.is_claimant
                      ? 'bg-cyan-500/15 text-cyan-300'
                      : 'bg-white/5 text-slate-300 light:bg-slate-100 light:text-slate-700'
                  }`}
                >
                  {person.is_claimant ? 'Ansvarig · ' : ''}{person.global_name || person.username}
                </span>
              ))}
            </div>
          )}
          {staffManageOpen && (
            <div className="rounded-2xl border border-white/10 bg-black/10 p-4 light:border-slate-200 light:bg-slate-50">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-black">Lägg till staff/admin</p>
                  <p className="text-xs text-slate-500">Huvudansvarig ligger alltid kvar.</p>
                </div>
                <button className="btn-soft h-9 w-9 p-0" onClick={() => setStaffManageOpen(false)}><X size={16} /></button>
              </div>
              <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
                {assignableStaff.map((person) => {
                  const personId = Number(person.id);
                  const isClaimant = personId === Number(claimant.user_id);
                  const checked = isClaimant || selectedStaffIds.includes(personId);
                  return (
                    <label key={person.id} className={`flex items-center gap-3 rounded-xl border px-3 py-3 ${checked ? 'border-cyan-400/30 bg-cyan-500/10' : 'border-white/10 bg-white/5 light:border-slate-200 light:bg-white'}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isClaimant}
                        onChange={() => setSelectedStaffIds((current) => checked
                          ? current.filter((id) => id !== personId)
                          : [...current, personId])}
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-bold">{person.global_name || person.username}</span>
                        <span className="block text-[10px] uppercase text-slate-500">{person.displayRole}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <LoadingButton className="btn-primary mt-4" loading={claimBusy} loadingText="Sparar..." onClick={saveStaffAssignments}>
                Spara ansvariga
              </LoadingButton>
            </div>
          )}
        </div>
      )}
      {todoCreateOpen && !state.linkedTask && (
        <div className="card space-y-4 border-cyan-400/25 bg-cyan-500/[0.04]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-black">Skapa todo från ticket</h2>
              <p className="mt-1 text-sm text-slate-400">Välj ansvariga. Alla som tilldelas får ett DM från boten.</p>
            </div>
            <button className="btn-soft h-10 w-10 p-0" onClick={() => setTodoCreateOpen(false)}><X size={18} /></button>
          </div>
          <label className="block">
            <span className="label">Prioritet</span>
            <select className="input" value={todoPriority} onChange={(event) => setTodoPriority(event.target.value)}>
              <option value="low">Låg</option>
              <option value="normal">Normal</option>
              <option value="high">Hög</option>
              <option value="urgent">Akut</option>
            </select>
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Script/resource" value={todoScriptName} onChange={setTodoScriptName} placeholder="qbox-policejob" />
            <Field label="Sökväg eller kategori" value={todoScriptPath} onChange={setTodoScriptPath} placeholder="resources/[qbox]/qbox-policejob" />
          </div>
          <div>
            <p className="label">Ansvariga utvecklare</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {todoDevelopers.map((person) => {
                const personId = Number(person.id);
                const checked = todoAssigneeIds.includes(personId);
                return (
                  <label key={person.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 ${checked ? 'border-emerald-400/35 bg-emerald-500/10' : 'border-white/10 bg-white/5 light:border-slate-200 light:bg-slate-50'}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setTodoAssigneeIds((current) => checked
                        ? current.filter((id) => id !== personId)
                        : [...current, personId])}
                    />
                    <span className="truncate font-bold">{person.global_name || person.username}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <LoadingButton loading={todoBusy} loadingText="Skapar och skickar DM..." className="btn-primary" onClick={createTodo}>
            <ClipboardList size={18} /> Skapa todo
          </LoadingButton>
        </div>
      )}

      <div className="space-y-3">
        {state.messages.map((msg) => (
          <div key={msg.id} className={`card ${msg.is_admin ? 'border-blue-400/30 bg-blue-500/10' : ''}`}>
            <div className="mb-2 flex items-center gap-3">
              <PrivacyImage loading="lazy" decoding="async" alt="" className="h-9 w-9 rounded-xl" src={msg.avatar ? `https://cdn.discordapp.com/avatars/${msg.discord_id}/${msg.avatar}.png?size=64` : `https://api.dicebear.com/9.x/initials/svg?seed=${msg.global_name || msg.username}`} />
              <div>
                <p className="font-bold">{msg.global_name || msg.username} {msg.is_admin ? <span className="text-blue-300">• Personal</span> : null}</p>
                <p className="text-xs text-slate-500">{formatDate(msg.created_at)}</p>
              </div>
            </div>
            <p className="whitespace-pre-wrap leading-7 text-slate-300 light:text-slate-700">{msg.message}</p>
          </div>
        ))}
      </div>

      {state.ticket.status === 'open' && (
        <form onSubmit={send} className="card space-y-3">
          <TextArea label="Svara" value={message} onChange={setMessage} />
          <LoadingButton loading={sending} loadingText="Skickar svar..." className="btn-primary"><Send size={18} /> Skicka svar</LoadingButton>
        </form>
      )}
    </div>
  );
}


const devTodoColumns = [
  { id: 'todo', title: 'Att göra', help: 'Saker som ska byggas' },
  { id: 'development', title: 'Under utveckling', help: 'Jobbas på just nu' },
  { id: 'testing', title: 'Under test', help: 'Behöver testas' },
  { id: 'done', title: 'Klar', help: 'Färdiga saker' }
];

const devPriorityLabels = {
  low: 'Låg',
  normal: 'Normal',
  high: 'Hög',
  urgent: 'Akut'
};

function DevTodoPage({ navigate }) {
  const [tasks, setTasks] = useState([]);
  const [devUsers, setDevUsers] = useState([]);
  const [draggingId, setDraggingId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', progress_text: '', script_name: '', script_path: '', priority: 'normal', status: 'todo', assignee_ids: [] });
  const [editForm, setEditForm] = useState(null);
  const [scriptFilter, setScriptFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [comments, setComments] = useState([]);
  const [comment, setComment] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [giteaStatus, setGiteaStatus] = useState(null);
  const [giteaBusy, setGiteaBusy] = useState('');
  const [prValue, setPrValue] = useState('');
  const openedLinkedTaskRef = useRef(null);

  const load = () => Promise.all([
    api('/api/dev/tasks'),
    api('/api/dev/users'),
    api('/api/dev/gitea/status').catch((err) => ({ error: err.message }))
  ]).then(([taskData, userData, giteaData]) => {
    setTasks(taskData.tasks || []);
    setDevUsers(userData.users || []);
    setGiteaStatus(giteaData.status || { configured: false, error: giteaData.error });
  });
  useEffect(() => { load(); }, []);

  const createTask = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const result = await api('/api/dev/tasks', { method: 'POST', body: JSON.stringify(form) });
      setNotice(result.dmFailures?.length
        ? `Uppgiften skapades, men DM misslyckades för: ${result.dmFailures.map((item) => item.name).join(', ')}.`
        : form.assignee_ids.length ? 'Uppgiften skapades och ansvariga fick DM.' : 'Uppgiften skapades.');
      setForm({ title: '', description: '', progress_text: '', script_name: '', script_path: '', priority: 'normal', status: 'todo', assignee_ids: [] });
      setShowCreate(false);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const openEditTask = (task) => {
    setEditForm({
      id: task.id,
      title: task.title || '',
      description: task.description || '',
      progress_text: task.progress_text || '',
      script_name: task.script_name || '',
      script_path: task.script_path || '',
      priority: task.priority || 'normal',
      status: task.status || 'todo',
      gitea_issue_number: task.gitea_issue_number || null,
      gitea_issue_url: task.gitea_issue_url || '',
      gitea_issue_state: task.gitea_issue_state || '',
      gitea_pr_number: task.gitea_pr_number || null,
      gitea_pr_url: task.gitea_pr_url || '',
      gitea_pr_state: task.gitea_pr_state || '',
      gitea_actions_status: task.gitea_actions_status || '',
      assignee_ids: Array.isArray(task.assignees) ? task.assignees.map((person) => Number(person.id)) : []
    });
    setShowCreate(false);
    setError('');
    setNotice('');
    setComment('');
    setPrValue(task.gitea_pr_number ? String(task.gitea_pr_number) : '');
    setComments([]);
    api(`/api/dev/tasks/${task.id}/comments`)
      .then((data) => setComments(data.comments || []))
      .catch((err) => setError(err.message));
  };

  const addComment = async () => {
    if (!editForm?.id || !comment.trim() || commentBusy) return;
    setCommentBusy(true);
    setError('');
    try {
      await api(`/api/dev/tasks/${editForm.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: comment })
      });
      setComment('');
      const data = await api(`/api/dev/tasks/${editForm.id}/comments`);
      setComments(data.comments || []);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCommentBusy(false);
    }
  };

  const setupGiteaWebhook = async () => {
    setGiteaBusy('webhook');
    setError('');
    setNotice('');
    try {
      const result = await api('/api/dev/gitea/webhook/setup', { method: 'POST', body: '{}' });
      setNotice(result.created ? 'Gitea-webhook skapades.' : 'Gitea-webhook är redan kopplad.');
      const status = await api('/api/dev/gitea/status');
      setGiteaStatus(status.status);
    } catch (err) {
      setError(err.message);
    } finally {
      setGiteaBusy('');
    }
  };

  const createGiteaIssue = async () => {
    if (!editForm?.id) return;
    setGiteaBusy('issue');
    setError('');
    setNotice('');
    try {
      const data = await api(`/api/dev/tasks/${editForm.id}/gitea/issue`, { method: 'POST', body: '{}' });
      if (data.task) {
        setEditForm((current) => current ? { ...current, ...data.task, assignee_ids: current.assignee_ids } : current);
        setTasks((current) => current.map((item) => item.id === data.task.id ? data.task : item));
      }
      setNotice(data.existing ? 'Uppgiften har redan ett Gitea-issue.' : 'Gitea-issue skapades och länkades.');
    } catch (err) {
      setError(err.message);
    } finally {
      setGiteaBusy('');
    }
  };

  const linkGiteaPr = async () => {
    if (!editForm?.id) return;
    setGiteaBusy('pr');
    setError('');
    setNotice('');
    try {
      const data = await api(`/api/dev/tasks/${editForm.id}/gitea/pr`, {
        method: 'POST',
        body: JSON.stringify({ pr: prValue })
      });
      if (data.task) {
        setEditForm((current) => current ? { ...current, ...data.task, assignee_ids: current.assignee_ids } : current);
        setTasks((current) => current.map((item) => item.id === data.task.id ? data.task : item));
      }
      setNotice('Pull request länkades till todon.');
    } catch (err) {
      setError(err.message);
    } finally {
      setGiteaBusy('');
    }
  };

  useEffect(() => {
    const taskId = Number(new URLSearchParams(window.location.search).get('task'));
    if (!Number.isInteger(taskId) || taskId < 1 || openedLinkedTaskRef.current === taskId) return;
    const task = tasks.find((item) => Number(item.id) === taskId);
    if (!task) return;
    openedLinkedTaskRef.current = taskId;
    openEditTask(task);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tasks]);

  const saveEditTask = async (e) => {
    e.preventDefault();
    if (!editForm?.id) return;
    setError('');
    setNotice('');
    const oldTasks = tasks;
    setTasks((current) => current.map((item) => item.id === editForm.id ? { ...item, ...editForm, updated_at: new Date().toISOString() } : item));
    try {
      const data = await api(`/api/dev/tasks/${editForm.id}`, { method: 'PATCH', body: JSON.stringify(editForm) });
      if (data.task) {
        setTasks((current) => current.map((item) => item.id === editForm.id ? data.task : item));
      } else {
        load();
      }
      if (data.dmFailures?.length) {
        setNotice(`Ändringen sparades, men DM misslyckades för: ${data.dmFailures.map((item) => item.name).join(', ')}.`);
      } else {
        setNotice('Ändringen sparades. Nytilldelade utvecklare fick DM.');
      }
      setEditForm(null);
    } catch (err) {
      setTasks(oldTasks);
      setError(err.message);
    }
  };

  const moveTask = async (status) => {
    if (!draggingId) return;
    const task = tasks.find((item) => String(item.id) === String(draggingId));
    setDraggingId(null);
    if (!task || task.status === status) return;

    const oldTasks = tasks;
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status } : item));
    try {
      await api(`/api/dev/tasks/${task.id}/move`, { method: 'POST', body: JSON.stringify({ status }) });
      load();
    } catch (err) {
      setTasks(oldTasks);
      setError(err.message);
    }
  };

  const deleteTask = async (id) => {
    if (!(await requestPortalConfirm({
      title: 'Ta bort uppgift',
      message: 'Ta bort denna uppgift?',
      confirmText: 'Ta bort',
      tone: 'danger'
    }))) return;
    await api(`/api/dev/tasks/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Utveckling</p>
          <h1 className="mt-2 text-4xl font-black">Utvecklaruppgifter</h1>
          <p className="mt-2 text-slate-400">Klicka på pennan för att redigera uppgiften och välja vilka utvecklare som ansvarar för den.</p>
        </div>
        <button className="btn-primary" onClick={() => setShowCreate((v) => !v)}><ClipboardList size={18} /> Ny uppgift</button>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}
      <div className="card flex flex-col gap-4 border-cyan-400/20 bg-cyan-500/[0.04] lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-sm font-black uppercase tracking-widest text-cyan-300">Gitea</p>
          <h2 className="mt-1 text-xl font-black">{giteaStatus?.repoOk ? `${giteaStatus.owner}/${giteaStatus.repo}` : 'Integration'}</h2>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-black">
            <span className={`rounded-full px-2.5 py-1 ${giteaStatus?.configured ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>{giteaStatus?.configured ? 'Konfigurerad' : 'Saknar config'}</span>
            <span className={`rounded-full px-2.5 py-1 ${giteaStatus?.repoOk ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{giteaStatus?.repoOk ? 'Repo OK' : 'Repo ej verifierat'}</span>
            <span className={`rounded-full px-2.5 py-1 ${giteaStatus?.webhookOk ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{giteaStatus?.webhookOk ? 'Webhook OK' : 'Webhook saknas'}</span>
            <span className="rounded-full bg-blue-500/15 px-2.5 py-1 text-blue-300">Actions: {giteaStatus?.actions?.status || 'Okänd'}</span>
          </div>
          {giteaStatus?.error && <p className="mt-2 text-sm text-red-300">{giteaStatus.error}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {giteaStatus?.repoUrl && (
            <a className="btn-soft" href={giteaStatus.repoUrl} target="_blank" rel="noreferrer">
              <ExternalLink size={17} /> Öppna repo
            </a>
          )}
          <LoadingButton type="button" className="btn-primary" loading={giteaBusy === 'webhook'} loadingText="Kopplar..." onClick={setupGiteaWebhook}>
            <GitBranch size={17} /> Koppla webhook
          </LoadingButton>
        </div>
      </div>
      <div className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black">Scriptfilter</h2>
          <p className="text-sm text-slate-400">Sök på resource/script, sökväg, titel eller ticketnummer.</p>
        </div>
        <label className="relative block w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
          <input className="input pl-11" value={scriptFilter} onChange={(event) => setScriptFilter(event.target.value)} placeholder="t.ex. qbox-policejob..." />
        </label>
      </div>

      {showCreate && (
        <form onSubmit={createTask} className="card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-black">Skapa uppgift</h2>
            <button type="button" className="btn-soft h-10 w-10 p-0" onClick={() => setShowCreate(false)}><X size={18} /></button>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Titel" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
            <label className="block">
              <span className="label">Status</span>
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {devTodoColumns.map((column) => <option key={column.id} value={column.id}>{column.title}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Prioritet</span>
              <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="low">Låg</option>
                <option value="normal">Normal</option>
                <option value="high">Hög</option>
                <option value="urgent">Akut</option>
              </select>
            </label>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Script/resource" value={form.script_name} onChange={(v) => setForm({ ...form, script_name: v })} placeholder="qbox-policejob" />
            <Field label="Sökväg eller kategori" value={form.script_path} onChange={(v) => setForm({ ...form, script_path: v })} placeholder="resources/[qbox]/qbox-policejob" />
          </div>
          <TextArea label="Beskrivning" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
          <TextArea label="Vad är gjort?" value={form.progress_text} onChange={(v) => setForm({ ...form, progress_text: v })} rows={4} />
          <div>
            <p className="label">Ansvariga utvecklare</p>
            <p className="mb-3 text-xs text-slate-500">Valda utvecklare får ett DM från boten när uppgiften skapas.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {devUsers.map((person) => {
                const personId = Number(person.id);
                const checked = form.assignee_ids.includes(personId);
                return (
                  <label key={person.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 ${checked ? 'border-emerald-400/35 bg-emerald-500/10' : 'border-white/10 bg-white/5 light:border-slate-200 light:bg-slate-50'}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setForm({
                        ...form,
                        assignee_ids: checked
                          ? form.assignee_ids.filter((id) => id !== personId)
                          : [...form.assignee_ids, personId]
                      })}
                    />
                    <span className="truncate font-bold">{person.global_name || person.username}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <button className="btn-primary"><Send size={18} /> Skapa</button>
        </form>
      )}

      {editForm && (
        <form onSubmit={saveEditTask} className="card space-y-4 border-blue-400/25 bg-blue-500/[0.04]">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-black">Redigera uppgift</h2>
              <p className="text-sm text-slate-400">Ändra uppgiften och välj vilka utvecklare som ansvarar för den.</p>
            </div>
            <button type="button" className="btn-soft h-10 w-10 p-0" onClick={() => setEditForm(null)}><X size={18} /></button>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Titel" value={editForm.title} onChange={(v) => setEditForm({ ...editForm, title: v })} />
            <label className="block">
              <span className="label">Status</span>
              <select className="input" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                {devTodoColumns.map((column) => <option key={column.id} value={column.id}>{column.title}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Prioritet</span>
              <select className="input" value={editForm.priority} onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}>
                <option value="low">Låg</option>
                <option value="normal">Normal</option>
                <option value="high">Hög</option>
                <option value="urgent">Akut</option>
              </select>
            </label>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Script/resource" value={editForm.script_name} onChange={(v) => setEditForm({ ...editForm, script_name: v })} placeholder="qbox-policejob" />
            <Field label="Sökväg eller kategori" value={editForm.script_path} onChange={(v) => setEditForm({ ...editForm, script_path: v })} placeholder="resources/[qbox]/qbox-policejob" />
          </div>
          <TextArea label="Beskrivning" value={editForm.description} onChange={(v) => setEditForm({ ...editForm, description: v })} />
          <TextArea label="Vad är gjort?" value={editForm.progress_text} onChange={(v) => setEditForm({ ...editForm, progress_text: v })} rows={5} />
          <div>
            <p className="label">Ansvariga utvecklare</p>
            <p className="mb-3 text-xs text-slate-500">Alla utvecklare från Discord visas här, även när de är offline eller aldrig har öppnat portalen.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {devUsers.map((person) => {
                const personId = Number(person.id);
                const checked = editForm.assignee_ids.includes(personId);
                return (
                  <label
                    key={person.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition ${checked ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200 light:text-emerald-800' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 light:border-slate-200 light:bg-slate-50 light:text-slate-700'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setEditForm({
                        ...editForm,
                        assignee_ids: checked
                          ? editForm.assignee_ids.filter((id) => id !== personId)
                          : [...editForm.assignee_ids, personId]
                      })}
                    />
                    <span className="min-w-0 truncate font-bold">{person.global_name || person.username}</span>
                  </label>
                );
              })}
              {devUsers.length === 0 && <p className="text-sm text-slate-500">Inga utvecklare hittades.</p>}
            </div>
          </div>
          <div className="rounded-2xl border border-cyan-400/20 bg-cyan-500/[0.04] p-4 light:border-cyan-200 light:bg-cyan-50">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="font-black">Gitea-koppling</p>
                <p className="text-xs text-slate-500">Skapa issue, länka PR och låt webhook uppdatera status när PR öppnas eller mergas.</p>
              </div>
              <LoadingButton type="button" className="btn-primary shrink-0" loading={giteaBusy === 'issue'} loadingText="Skapar..." onClick={createGiteaIssue}>
                <GitBranch size={17} /> {editForm.gitea_issue_number ? 'Issue finns' : 'Skapa issue'}
              </LoadingButton>
            </div>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-black/10 p-3 light:border-slate-200 light:bg-white">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Issue</p>
                {editForm.gitea_issue_url ? (
                  <a className="mt-1 inline-flex items-center gap-1.5 font-black text-cyan-300 hover:text-cyan-200" href={editForm.gitea_issue_url} target="_blank" rel="noreferrer">
                    #{editForm.gitea_issue_number} · {editForm.gitea_issue_state || 'open'} <ExternalLink size={14} />
                  </a>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">Inget Gitea-issue ännu.</p>
                )}
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/10 p-3 light:border-slate-200 light:bg-white">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Pull request</p>
                {editForm.gitea_pr_url ? (
                  <a className="mt-1 inline-flex items-center gap-1.5 font-black text-purple-300 hover:text-purple-200" href={editForm.gitea_pr_url} target="_blank" rel="noreferrer">
                    PR #{editForm.gitea_pr_number} · {editForm.gitea_pr_state || 'open'} <ExternalLink size={14} />
                  </a>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">Ingen PR länkad.</p>
                )}
                <p className="mt-2 text-xs text-slate-500">Actions: {editForm.gitea_actions_status || giteaStatus?.actions?.status || 'Okänd'}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                className="input flex-1"
                value={prValue}
                onChange={(event) => setPrValue(event.target.value)}
                placeholder="PR-nummer eller Gitea-länk..."
              />
              <LoadingButton type="button" className="btn-soft" loading={giteaBusy === 'pr'} loadingText="Länkar..." onClick={linkGiteaPr}>
                <GitPullRequest size={17} /> Länka PR
              </LoadingButton>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/10 p-4 light:border-slate-200 light:bg-slate-50">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-black">Intern teknisk diskussion</p>
                <p className="text-xs text-slate-500">Kommentarerna visas endast för utvecklare och ägare.</p>
              </div>
              <span className="rounded-full bg-cyan-500/10 px-2.5 py-1 text-xs font-black text-cyan-300">{comments.length}</span>
            </div>
            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
              {comments.map((item) => (
                <div className="rounded-2xl bg-white/5 p-3 light:bg-white" key={item.id}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-black">{item.global_name || item.username}</p>
                    <p className="text-[10px] text-slate-500">{formatDate(item.created_at)}</p>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300 light:text-slate-700">{item.body}</p>
                </div>
              ))}
              {!comments.length && <p className="py-3 text-center text-sm text-slate-500">Inga kommentarer ännu.</p>}
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <textarea
                className="input min-h-20 flex-1"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Skriv en intern kommentar..."
                maxLength={5000}
              />
              <LoadingButton type="button" className="btn-soft sm:self-end" loading={commentBusy} loadingText="Skickar..." onClick={addComment}>
                <Send size={17} /> Kommentera
              </LoadingButton>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary"><Send size={18} /> Spara</button>
            <button type="button" className="btn-soft" onClick={() => setEditForm({ ...editForm, priority: editForm.priority === 'urgent' ? 'normal' : 'urgent' })}>Markera {editForm.priority === 'urgent' ? 'inte akut' : 'akut'}</button>
          </div>
        </form>
      )}

      <div className="grid gap-4 xl:grid-cols-4">
        {devTodoColumns.map((column) => {
          const query = scriptFilter.trim().toLowerCase();
          const columnTasks = tasks.filter((task) => {
            if (task.status !== column.id) return false;
            if (!query) return true;
            return [
              task.title,
              task.description,
              task.script_name,
              task.script_path,
              task.source_ticket_id ? `ticket ${task.source_ticket_id}` : ''
            ].filter(Boolean).join(' ').toLowerCase().includes(query);
          });
          return (
            <section
              key={column.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => moveTask(column.id)}
              className="min-h-[360px] rounded-3xl border border-white/10 bg-white/[0.045] p-4 shadow-soft light:border-slate-200 light:bg-white"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black">{column.title}</h2>
                  <p className="text-xs text-slate-500">{column.help}</p>
                </div>
                <span className="rounded-full bg-blue-500/15 px-3 py-1 text-sm font-black text-blue-300 light:text-blue-700">{columnTasks.length}</span>
              </div>

              <div className="space-y-3">
                {columnTasks.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-white/15 p-5 text-center text-sm text-slate-500 light:border-slate-300">
                    Släpp uppgifter här
                  </div>
                )}
                {columnTasks.map((task) => (
                  <article
                    key={task.id}
                    draggable
                    onDragStart={() => setDraggingId(task.id)}
                    onDragEnd={() => setDraggingId(null)}
                    className={`group cursor-grab rounded-2xl border bg-slate-950/55 p-4 transition active:cursor-grabbing light:bg-slate-50 ${task.priority === 'urgent' ? 'border-red-400/35 shadow-[0_0_28px_rgba(239,68,68,.08)]' : 'border-white/10 light:border-slate-200'} ${String(draggingId) === String(task.id) ? 'scale-[.98] opacity-60' : 'hover:-translate-y-0.5 hover:border-blue-400/35'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="min-w-0 flex-1 text-base font-black">{task.title}</p>
                          {Array.isArray(task.assignees) && task.assignees.length > 0 ? (
                            <div className="flex max-w-full shrink-0 flex-wrap justify-end gap-1.5">
                              {task.assignees.map((person) => (
                                <span
                                  key={person.id}
                                  className="inline-flex max-w-[120px] items-center rounded-full border border-emerald-400/20 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-black text-emerald-300 shadow-[0_0_18px_rgba(16,185,129,.12)] light:text-emerald-700"
                                  title={person.global_name || person.username || 'Utvecklare'}
                                >
                                  <span className="truncate">{person.tag || `@${person.username || person.global_name || 'dev'}`}</span>
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                        {task.description && <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-slate-400 light:text-slate-600">{task.description}</p>}
                        {(task.script_name || task.script_path) && (
                          <div className="mt-3 rounded-2xl border border-amber-400/15 bg-amber-500/10 p-3">
                            <p className="text-[10px] font-black uppercase tracking-widest text-amber-300 light:text-amber-700">Script</p>
                            <p className="mt-1 font-black text-amber-100 light:text-amber-900">{task.script_name || 'Okänt script'}</p>
                            {task.script_path && <p className="mt-1 break-all text-xs text-amber-200/80 light:text-amber-800">{task.script_path}</p>}
                          </div>
                        )}
                        {task.source_ticket_id && (
                          <button
                            type="button"
                            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 px-2.5 py-1 text-xs font-black text-cyan-300 transition hover:bg-cyan-500/20"
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/tickets/${task.source_ticket_id}`);
                            }}
                          >
                            <Ticket size={13} /> Ticket #{task.source_ticket_id}
                          </button>
                        )}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {task.gitea_issue_url && (
                            <a
                              href={task.gitea_issue_url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(event) => event.stopPropagation()}
                              className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 px-2.5 py-1 text-xs font-black text-cyan-300 transition hover:bg-cyan-500/20"
                            >
                              <GitBranch size={13} /> Issue #{task.gitea_issue_number}
                            </a>
                          )}
                          {task.gitea_pr_url && (
                            <a
                              href={task.gitea_pr_url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(event) => event.stopPropagation()}
                              className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/10 px-2.5 py-1 text-xs font-black text-purple-300 transition hover:bg-purple-500/20"
                            >
                              <GitPullRequest size={13} /> PR #{task.gitea_pr_number} · {task.gitea_pr_state || 'open'}
                            </a>
                          )}
                          {task.gitea_actions_status && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-2.5 py-1 text-xs font-black text-blue-300">
                              <Activity size={13} /> {task.gitea_actions_status}
                            </span>
                          )}
                        </div>
                        {task.progress_text && (
                          <div className="mt-3 rounded-2xl border border-emerald-400/15 bg-emerald-500/10 p-3">
                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300 light:text-emerald-700">Gjort</p>
                            <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-emerald-100 light:text-emerald-800">{task.progress_text}</p>
                          </div>
                        )}
                        {Number(task.comments_count || 0) > 0 && (
                          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-400 light:bg-slate-100">
                            <MessageSquare size={13} /> {task.comments_count} kommentarer
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100">
                        <button type="button" className="rounded-xl p-2 text-slate-500 transition hover:bg-blue-500/10 hover:text-blue-300" onClick={(e) => { e.stopPropagation(); openEditTask(task); }} title="Edit"><PenLine size={16} /></button>
                        <button type="button" className="rounded-xl p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-300" onClick={(e) => { e.stopPropagation(); deleteTask(task.id); }} title="Ta bort">×</button>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-black ${task.priority === 'urgent' ? 'bg-red-500/15 text-red-300 light:text-red-700' : task.priority === 'high' ? 'bg-amber-500/15 text-amber-300 light:text-amber-700' : 'bg-blue-500/15 text-blue-300 light:text-blue-700'}`}>{devPriorityLabels[task.priority] || task.priority}</span>
                      <span className="text-xs text-slate-500">{formatDate(task.updated_at || task.created_at)}</span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function DevInstallerPage() {
  const [data, setData] = useState({ requests: [], sourceReady: false, canSeeAll: false, canUploadSource: false, currentVersion: '', source: null });
  const [busy, setBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadVersion, setUploadVersion] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => api('/api/dev/installer/requests').then(setData);
  useEffect(() => { load().catch((err) => setError(err.message)); }, []);

  const requestInstaller = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api('/api/dev/installer/requests', { method: 'POST', body: '{}' });
      setNotice('Förfrågan skickad till Discord för godkännande.');
      await load();
    } catch (err) {
      setError(err.message);
      await load().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const statusText = {
    pending: 'Väntar på Discord-godkännande',
    approved: 'Godkänd',
    denied: 'Nekad',
    superseded: 'Ersatt av ny begäran',
    revoked: 'Spärrad'
  };

  const revokeInstaller = async (request) => {
    if (!(await requestPortalConfirm({
      title: 'Spärra dev-program',
      message: `Spärra dev-programmet för ${request.requested_by_name || request.gitea_username || `#${request.id}`}? Token tas bort, paketfilen raderas och repo-access tas bort.`,
      confirmText: 'Spärra',
      tone: 'danger'
    }))) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/api/dev/installer/requests/${request.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Spärrad från owner/dev-installer-panelen' })
      });
      setNotice(`Dev-programmet spärrades för förfrågan #${request.id}.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const uploadInstallerSource = async () => {
    if (!uploadFile) {
      setError('Välj en ZIP-fil först.');
      return;
    }
    if (!uploadFile.name.toLowerCase().endsWith('.zip')) {
      setError('Devprogrammet måste vara en ZIP-fil.');
      return;
    }
    if (!(await requestPortalConfirm({
      title: 'Ladda upp nytt devprogram',
      message: `Byt aktuell devprogram-ZIP till ${uploadFile.name}? Gamla godkända paket blir gamla och byggs om när de laddas ner.`,
      confirmText: 'Ladda upp',
      tone: 'warning'
    }))) return;
    setUploadBusy(true);
    setError('');
    setNotice('');
    try {
      const params = new URLSearchParams();
      params.set('filename', uploadFile.name);
      if (uploadVersion.trim()) params.set('version', uploadVersion.trim());
      if (uploadNotes.trim()) params.set('notes', uploadNotes.trim());
      const result = await api(`/api/dev/installer/source?${params.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/zip'
        },
        body: await uploadFile.arrayBuffer()
      });
      setNotice(`Nytt devprogram uppladdat: ${result.source?.version || 'klar'}. ${Number(result.stalePackages || 0)} gamla paket kommer byggas om vid nedladdning.`);
      setUploadFile(null);
      setUploadVersion('');
      setUploadNotes('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Utveckling</p>
          <h1 className="mt-2 text-4xl font-black">Dev-installer</h1>
          <p className="mt-2 text-slate-400">
            {data.canSeeAll
              ? 'Ägare/admin ser alla installerpaket. Vanliga utvecklare ser bara sina egna.'
              : 'Begär ett personligt paket. Efter Discord-godkännande skapas Gitea-konto, token och färdig config automatiskt.'}
          </p>
          {data.currentVersion && (
            <p className="mt-2 inline-flex rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-black text-cyan-200">
              Aktuell installer-version: {data.currentVersion}
            </p>
          )}
        </div>
        <LoadingButton className="btn-primary" loading={busy} loadingText="Skickar..." disabled={!data.sourceReady} onClick={requestInstaller}>
          <Download size={18} /> Begär paket
        </LoadingButton>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}
      {!data.sourceReady && <ErrorBox message="Installer-ZIP saknas på servern. Lägg den i data/dev-installer först." />}

      {data.canUploadSource && (
        <div className="card">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-black uppercase tracking-widest text-rose-300">Owner</p>
              <h2 className="mt-2 text-2xl font-black">Ladda upp nytt devprogram</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                Ladda upp en ny käll-ZIP. Portalen sparar backup på gamla ZIPen, uppdaterar versionen och markerar äldre personliga paket som gamla.
              </p>
              {data.source && (
                <div className="mt-4 grid gap-2 text-sm text-slate-400 sm:grid-cols-2">
                  <p><span className="font-black text-slate-300">Aktuell:</span> {data.source.version || data.currentVersion}</p>
                  <p><span className="font-black text-slate-300">Fil:</span> {data.source.filename || 'okänd'}</p>
                  <p><span className="font-black text-slate-300">Storlek:</span> {data.source.size ? `${(Number(data.source.size) / 1024 / 1024).toFixed(1)} MB` : '-'}</p>
                  <p><span className="font-black text-slate-300">Uppladdad:</span> {data.source.uploadedAt ? formatDate(data.source.uploadedAt) : '-'}</p>
                </div>
              )}
            </div>
            <div className="w-full space-y-3 lg:max-w-md">
              <label className="block">
                <span className="label">Ny ZIP-fil</span>
                <input
                  className="input"
                  type="file"
                  accept=".zip,application/zip,application/x-zip-compressed"
                  onChange={(event) => setUploadFile(event.target.files?.[0] || null)}
                />
              </label>
              <Field label="Version (valfritt)" value={uploadVersion} onChange={setUploadVersion} />
              <TextArea label="Intern anteckning (valfritt)" value={uploadNotes} onChange={setUploadNotes} rows={3} />
              <LoadingButton className="btn-primary w-full" loading={uploadBusy} loadingText="Laddar upp..." disabled={!uploadFile} onClick={uploadInstallerSource}>
                <Download size={18} /> Ladda upp devprogram
              </LoadingButton>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="text-2xl font-black">Så funkar det</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {[
            ['1', 'Begär paket', 'Portalen skickar en approval till Discord-boten.'],
            ['2', 'Godkänn i Discord', 'Godkänn skapar Gitea-användare och personlig token.'],
            ['3', 'Ladda ner och kör', 'Paketet innehåller färdig config. Token visas inte i Discord.']
          ].map(([number, title, text]) => (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 light:border-slate-200 light:bg-slate-50" key={number}>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-sm font-black text-white">{number}</span>
              <p className="mt-3 font-black">{title}</p>
              <p className="mt-1 text-sm text-slate-400 light:text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3">
        {data.requests.length === 0 && <div className="card text-slate-400">Inga installerförfrågningar ännu.</div>}
        {data.requests.map((request) => (
          <div className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" key={request.id}>
            <div>
              <p className="text-lg font-black">Förfrågan #{request.id}</p>
              {data.canSeeAll && (
                <p className="mt-1 text-sm font-bold text-blue-300">
                  {request.requested_by_name || 'Okänd användare'} {request.requested_by_discord_id ? `· ${request.requested_by_discord_id}` : ''}
                </p>
              )}
              <p className="mt-1 text-sm text-slate-400">{statusText[request.status] || request.status} · Skapad {formatDate(request.created_at)}</p>
              {request.package_build_version && (
                <p className={`mt-1 text-xs font-bold ${request.package_is_current ? 'text-emerald-300' : 'text-amber-300'}`}>
                  Paketversion: {request.package_build_version}{request.package_is_current ? ' · aktuell' : ' · byggs om vid nedladdning'}
                </p>
              )}
              {request.reviewed_at && <p className="mt-1 text-xs text-slate-500">Beslut av {request.reviewed_by_name || 'Discord'} · {formatDate(request.reviewed_at)}</p>}
              {request.gitea_username && <p className="mt-1 text-xs text-cyan-300">Gitea-user: {request.gitea_username}</p>}
              {request.package_password && (
                <div className="mt-3 rounded-2xl border border-amber-400/20 bg-amber-500/10 p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">ZIP-lösenord</p>
                  <p className="mt-1 select-all break-all font-mono text-sm font-black text-amber-100">{request.package_password}</p>
                </div>
              )}
              {request.superseded_at && <p className="mt-1 text-xs text-slate-500">Ersatt {formatDate(request.superseded_at)}</p>}
              {request.error && <p className="mt-2 text-sm text-red-300">{request.error}</p>}
            </div>
            {request.status === 'approved' && request.has_package ? (
              <div className="flex flex-wrap gap-2">
                <a className="btn-primary shrink-0" href={`/api/dev/installer/requests/${request.id}/download`}>
                  <Download size={18} /> Ladda ner
                </a>
              </div>
            ) : (
              <span className={`rounded-full px-3 py-1 text-sm font-black ${request.status === 'pending' ? 'bg-amber-500/15 text-amber-300' : request.status === 'denied' ? 'bg-red-500/15 text-red-300' : 'bg-slate-500/15 text-slate-300'}`}>
                {statusText[request.status] || request.status}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DevGiteaPage({ user }) {
  const [data, setData] = useState(null);
  const [accountsData, setAccountsData] = useState(null);
  const [error, setError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [accountBusy, setAccountBusy] = useState('');
  const [selectedPortalUserId, setSelectedPortalUserId] = useState('');
  const [customUsername, setCustomUsername] = useState('');
  const [lastCode, setLastCode] = useState(null);
  const [loading, setLoading] = useState(true);
  const canManageGiteaAccounts = canAccessOwnerTools(user);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api('/api/dev/gitea/dashboard'));
      if (canManageGiteaAccounts) {
        setAccountsData(await api('/api/admin/gitea/accounts'));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [canManageGiteaAccounts]);

  const reloadAccounts = async () => {
    if (!canManageGiteaAccounts) return;
    setAccountError('');
    setAccountsData(await api('/api/admin/gitea/accounts'));
  };

  const createGiteaAccount = async () => {
    setAccountBusy('create');
    setAccountError('');
    setAccountNotice('');
    setLastCode(null);
    try {
      const body = selectedPortalUserId
        ? { portal_user_id: Number(selectedPortalUserId) }
        : { username: customUsername };
      const result = await api('/api/admin/gitea/accounts', { method: 'POST', body: JSON.stringify(body) });
      setLastCode(result);
      setAccountNotice(result.dmSent
        ? `Gitea-konto klart: ${result.account?.username}. Dev fick DM med Gitea-login och dev-programinfo.`
        : result.dmError
          ? `Gitea-konto klart, men DM misslyckades: ${result.dmError}`
          : `Gitea-konto klart: ${result.account?.username}. Ingen länkad portal-dev hittades, kopiera koden manuellt.`);
      setSelectedPortalUserId('');
      setCustomUsername('');
      await reloadAccounts();
    } catch (err) {
      setAccountError(err.message);
    } finally {
      setAccountBusy('');
    }
  };

  const resetGiteaPassword = async (username) => {
    setAccountBusy(`reset:${username}`);
    setAccountError('');
    setAccountNotice('');
    setLastCode(null);
    try {
      const result = await api(`/api/admin/gitea/accounts/${encodeURIComponent(username)}/reset-password`, { method: 'POST' });
      setLastCode(result);
      setAccountNotice(result.dmSent
        ? `Ny kod skapad för ${username}. Dev fick DM med ny Gitea-login.`
        : result.dmError
          ? `Ny kod skapad, men DM misslyckades: ${result.dmError}`
          : `Ny kod skapad för ${username}. Ingen länkad portal-dev hittades, kopiera koden manuellt.`);
      await reloadAccounts();
    } catch (err) {
      setAccountError(err.message);
    } finally {
      setAccountBusy('');
    }
  };

  const deleteGiteaAccount = async (username) => {
    if (!(await requestPortalConfirm({
      title: 'Ta bort Gitea-konto',
      message: `Ta bort Gitea-kontot ${username}?`,
      confirmText: 'Ta bort',
      tone: 'danger'
    }))) return;
    setAccountBusy(`delete:${username}`);
    setAccountError('');
    setAccountNotice('');
    try {
      await api(`/api/admin/gitea/accounts/${encodeURIComponent(username)}`, { method: 'DELETE' });
      setAccountNotice(`Gitea-kontot ${username} togs bort.`);
      await reloadAccounts();
    } catch (err) {
      setAccountError(err.message);
    } finally {
      setAccountBusy('');
    }
  };

  const revokeGiteaInstaller = async (request) => {
    if (!request?.id) return;
    if (!(await requestPortalConfirm({
      title: 'Spärra dev-program',
      message: `Spärra dev-programmet för ${request.requested_by_name || request.gitea_username || `#${request.id}`}? Token tas bort, paketfilen raderas och repo-access tas bort.`,
      confirmText: 'Spärra',
      tone: 'danger'
    }))) return;
    setAccountBusy(`revoke-installer:${request.id}`);
    setAccountError('');
    setAccountNotice('');
    try {
      await api(`/api/dev/installer/requests/${request.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Spärrad från Gitea-devkonton' })
      });
      setAccountNotice(`Dev-programmet spärrades för ${request.gitea_username || request.requested_by_name || `#${request.id}`}.`);
      await reloadAccounts();
    } catch (err) {
      setAccountError(err.message);
    } finally {
      setAccountBusy('');
    }
  };

  const installerStatusText = {
    pending: 'Väntar',
    approved: 'Aktivt',
    denied: 'Nekat',
    superseded: 'Ersatt',
    revoked: 'Spärrat'
  };

  const repoUrl = data?.repo?.html_url || (data?.publicUrl && data?.owner && data?.repoName ? `${data.publicUrl}/${data.owner}/${data.repoName}` : '');
  const branches = Array.isArray(data?.branches) ? data.branches : [];
  const commits = Array.isArray(data?.commits) ? data.commits : [];
  const issues = Array.isArray(data?.issues) ? data.issues : [];
  const pulls = Array.isArray(data?.pulls) ? data.pulls : [];
  const hooks = Array.isArray(data?.hooks) ? data.hooks : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Utveckling</p>
          <h1 className="mt-2 text-4xl font-black">Gitea</h1>
          <p className="mt-2 text-slate-400">Repo, branches, commits, issues, pull requests, webhook och actions/status på samma ställe.</p>
        </div>
        <button className="btn-soft shrink-0" disabled={loading} onClick={load}>
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} /> Uppdatera
        </button>
      </div>

      {error && <ErrorBox message={error} />}
      {loading && !data ? <LoadingCard /> : null}
      {data && !data.configured && <ErrorBox message={data.error || 'Gitea är inte konfigurerat.'} />}

      {data?.configured && (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ['Repo', data.repo?.full_name || `${data.owner}/${data.repoName}`, data.repo?.private ? 'Privat repo' : 'Publikt repo', GitBranch],
              ['Branches', String(branches.length), `Default: ${data.defaultBranch}`, GitBranch],
              ['Öppna issues', String(issues.length), issues.error || 'Från Gitea', Bug],
              ['Öppna PRs', String(pulls.length), pulls.error || 'Pull requests', GitPullRequest]
            ].map(([title, value, detail, Icon]) => (
              <div className="card" key={title}>
                <Icon size={26} className="text-cyan-300" />
                <p className="mt-4 text-sm font-black uppercase tracking-widest text-slate-500">{title}</p>
                <p className="mt-1 text-2xl font-black">{value}</p>
                <p className="mt-1 text-sm text-slate-400">{detail}</p>
              </div>
            ))}
          </div>

          <div className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-black">{data.repo?.full_name || `${data.owner}/${data.repoName}`}</h2>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-black">
                <span className={`rounded-full px-2.5 py-1 ${data.status?.repoOk ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>{data.status?.repoOk ? 'Repo OK' : 'Repo fel'}</span>
                <span className={`rounded-full px-2.5 py-1 ${data.status?.webhookOk ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{data.status?.webhookOk ? 'Webhook OK' : 'Webhook saknas'}</span>
                <span className="rounded-full bg-blue-500/15 px-2.5 py-1 text-blue-300">Actions/status: {data.status?.actions?.status || 'Okänd'}</span>
              </div>
            </div>
            {repoUrl && <a className="btn-primary" href={repoUrl} target="_blank" rel="noreferrer"><ExternalLink size={17} /> Öppna Gitea</a>}
          </div>

          {canManageGiteaAccounts && (
            <div className="card">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-sm font-black uppercase tracking-widest text-cyan-300">Owner</p>
                  <h2 className="mt-1 text-2xl font-black">Gitea-devkonton</h2>
                  <p className="mt-1 text-sm text-slate-400">Ägare och Head of Development kan skapa/resetta konto. Länkade devs får DM med Gitea-login och info om dev-programmet.</p>
                </div>
                <button className="btn-soft shrink-0" onClick={reloadAccounts}><RefreshCw size={17} /> Uppdatera konton</button>
              </div>

              {accountError && <div className="mt-4"><ErrorBox message={accountError} /></div>}
              {accountNotice && <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{accountNotice}</div>}
              {lastCode?.initialPassword && (
                <div className="mt-4 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">Gitea-kod / första lösenord</p>
                  <p className="mt-2 select-all break-all font-mono text-lg font-black text-amber-100">{lastCode.initialPassword}</p>
                  <p className="mt-2 text-sm text-amber-100/80">Login: <a className="underline" href={lastCode.loginUrl} target="_blank" rel="noreferrer">{lastCode.loginUrl}</a>. Måste bytas vid första inloggning. {lastCode.dmSent ? 'Koden har också skickats i DM.' : 'Kopiera manuellt om DM inte gick.'}</p>
                </div>
              )}

              <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_auto]">
                <select className="input" value={selectedPortalUserId} onChange={(event) => setSelectedPortalUserId(event.target.value)}>
                  <option value="">Välj portal-dev...</option>
                  {(accountsData?.portalDevelopers || []).map((dev) => (
                    <option value={dev.id} key={dev.id}>{dev.name} · {dev.suggested_username}</option>
                  ))}
                </select>
                <LoadingButton className="btn-primary" loading={accountBusy === 'create'} loadingText="Skapar..." onClick={createGiteaAccount} disabled={!selectedPortalUserId && !customUsername.trim()}>
                  Lägg till / skapa kod
                </LoadingButton>
              </div>
              <input className="input mt-3" value={customUsername} onChange={(event) => setCustomUsername(event.target.value)} placeholder="Eller skriv eget Gitea-användarnamn..." />

              <div className="mt-5 grid gap-2">
                {(accountsData?.accounts || []).map((account) => (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4 light:border-slate-200 light:bg-slate-50" key={account.id || account.username}>
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-black">{account.username}</p>
                        <p className="mt-1 text-sm text-slate-400">{account.full_name || 'Inget namn'} · {account.email || 'ingen e-post'}</p>
                        {account.portal_name && <p className="mt-1 text-xs font-bold text-cyan-200">Länkad portal-dev: {account.portal_name}</p>}
                        <p className={`mt-1 text-xs font-black ${account.active ? 'text-emerald-300' : 'text-red-300'}`}>{account.active ? 'Aktiv' : 'Inaktiv'}</p>
                        {account.latest_installer && (
                          <div className={`mt-3 rounded-2xl border p-3 text-xs ${
                            account.latest_installer.status === 'revoked'
                              ? 'border-red-400/25 bg-red-500/10'
                              : account.latest_installer.fingerprint
                                ? 'border-cyan-400/20 bg-cyan-500/10'
                                : 'border-amber-400/20 bg-amber-500/10'
                          }`}>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-black uppercase tracking-widest text-cyan-300">Dev-program #{account.latest_installer.id}</p>
                              <span className={`rounded-full px-2 py-0.5 font-black ${
                                account.latest_installer.status === 'revoked'
                                  ? 'bg-red-500/15 text-red-300'
                                  : account.latest_installer.status === 'approved'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-slate-500/15 text-slate-300'
                              }`}>
                                {installerStatusText[account.latest_installer.status] || account.latest_installer.status}
                              </span>
                            </div>
                            {account.latest_installer.fingerprint ? (
                              <>
                                <p className="mt-2 text-slate-300">Bunden dator: {account.latest_installer.fingerprint.hostname || 'Okänd'} · User: {account.latest_installer.fingerprint.windowsUsername || 'Okänd'}</p>
                                <p className="mt-1 break-all font-mono text-slate-500">Hash: {account.latest_installer.fingerprint.machineIdHash || 'saknas'}</p>
                                <p className="mt-1 text-slate-500">
                                  Första körning: {account.latest_installer.first_seen_at ? formatDate(account.latest_installer.first_seen_at) : 'Aldrig'} · Senast: {account.latest_installer.last_seen_at ? formatDate(account.latest_installer.last_seen_at) : 'Aldrig'}
                                </p>
                              </>
                            ) : (
                              <p className="mt-2 text-amber-200">Inte låst till någon dator än.</p>
                            )}
                            {account.latest_installer.revoked_at && (
                              <p className="mt-2 text-red-200">Spärrad {formatDate(account.latest_installer.revoked_at)}{account.latest_installer.revoked_reason ? ` · ${account.latest_installer.revoked_reason}` : ''}</p>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <LoadingButton className="btn-soft" loading={accountBusy === `reset:${account.username}`} loadingText="Skapar..." onClick={() => resetGiteaPassword(account.username)}>
                          Ny kod
                        </LoadingButton>
                        {account.latest_installer?.status === 'approved' && (
                          <LoadingButton className="btn-danger" loading={accountBusy === `revoke-installer:${account.latest_installer.id}`} loadingText="Spärrar..." onClick={() => revokeGiteaInstaller(account.latest_installer)}>
                            Spärra dev-program
                          </LoadingButton>
                        )}
                        <LoadingButton className="btn-danger" loading={accountBusy === `delete:${account.username}`} loadingText="Tar bort..." onClick={() => deleteGiteaAccount(account.username)}>
                          Ta bort
                        </LoadingButton>
                      </div>
                    </div>
                  </div>
                ))}
                {accountsData && !(accountsData.accounts || []).length && <p className="text-sm text-slate-500">Inga Gitea-devkonton hittades.</p>}
              </div>
            </div>
          )}

          <div className="grid gap-4 xl:grid-cols-2">
            <GiteaList
              title="Senaste commits"
              empty="Inga commits hittades."
              items={commits}
              render={(commit) => ({
                title: commit.commit?.message?.split('\n')[0] || commit.message || commit.sha,
                meta: `${commit.commit?.author?.name || commit.author?.login || 'Okänd'} · ${commit.sha?.slice(0, 8) || ''}`,
                url: commit.html_url || commit.url
              })}
            />
            <GiteaList
              title="Branches"
              empty="Inga branches hittades."
              items={branches}
              render={(branch) => ({
                title: branch.name,
                meta: branch.name === data.defaultBranch ? 'Default branch' : branch.commit?.id?.slice(0, 8) || '',
                url: repoUrl ? `${repoUrl}/src/branch/${encodeURIComponent(branch.name)}` : ''
              })}
            />
            <GiteaList
              title="Öppna issues"
              empty="Inga öppna issues."
              items={issues}
              render={(issue) => ({
                title: `#${issue.number} · ${issue.title}`,
                meta: `${issue.user?.login || 'Okänd'} · ${issue.state}`,
                url: issue.html_url
              })}
            />
            <GiteaList
              title="Öppna pull requests"
              empty="Inga öppna PRs."
              items={pulls}
              render={(pull) => ({
                title: `#${pull.number} · ${pull.title}`,
                meta: `${pull.user?.login || 'Okänd'} · ${pull.state}`,
                url: pull.html_url
              })}
            />
          </div>

          <div className="card">
            <h2 className="text-2xl font-black">Webhooks</h2>
            <div className="mt-4 grid gap-2">
              {hooks.map((hook) => (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 light:border-slate-200 light:bg-slate-50" key={hook.id}>
                  <p className="font-black">{hook.type || 'Webhook'} #{hook.id}</p>
                  <p className="mt-1 break-all text-sm text-slate-400">{hook.config?.url || 'Ingen URL'}</p>
                  <p className={`mt-1 text-xs font-black ${hook.active ? 'text-emerald-300' : 'text-red-300'}`}>{hook.active ? 'Aktiv' : 'Inaktiv'}</p>
                </div>
              ))}
              {!hooks.length && <p className="text-sm text-slate-500">Inga webhooks hittades.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function GiteaList({ title, items, empty, render }) {
  const list = Array.isArray(items) ? items : [];
  const error = !Array.isArray(items) && items?.error;
  return (
    <div className="card">
      <h2 className="text-2xl font-black">{title}</h2>
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      <div className="mt-4 space-y-2">
        {list.map((item, index) => {
          const rendered = render(item);
          return (
            <a
              key={`${rendered.title}-${index}`}
              href={rendered.url || '#'}
              target={rendered.url ? '_blank' : undefined}
              rel={rendered.url ? 'noreferrer' : undefined}
              className="block rounded-2xl border border-white/10 bg-white/5 p-3 transition hover:border-blue-400/35 hover:bg-white/10 light:border-slate-200 light:bg-slate-50"
            >
              <p className="font-black">{rendered.title}</p>
              <p className="mt-1 text-sm text-slate-400">{rendered.meta}</p>
            </a>
          );
        })}
        {!list.length && !error && <p className="text-sm text-slate-500">{empty}</p>}
      </div>
    </div>
  );
}


function DevChangelogPage() {
  const [entries, setEntries] = useState([]);
  const [form, setForm] = useState({ title: '', version: '', body: '', is_public: false });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/api/dev/changelog').then((data) => setEntries(data.entries || []));
  useEffect(() => { load(); }, []);

  const reset = () => {
    setForm({ title: '', version: '', body: '', is_public: false });
    setEditing(null);
    setError('');
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const path = editing ? `/api/dev/changelog/${editing}` : '/api/dev/changelog';
      await api(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) });
      reset();
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const edit = (entry) => {
    setEditing(entry.id);
    setForm({
      title: entry.title || '',
      version: entry.version || '',
      body: entry.body || '',
      is_public: Boolean(entry.is_public)
    });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (id) => {
    if (!(await requestPortalConfirm({
      title: 'Ta bort changelog',
      message: 'Ta bort denna changelog?',
      confirmText: 'Ta bort',
      tone: 'danger'
    }))) return;
    await api(`/api/dev/changelog/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Utveckling</p>
        <h1 className="mt-2 text-4xl font-black">Ändringslogg</h1>
        <p className="mt-2 text-slate-400">Skriv interna versionsanteckningar eller markera dem som publika när de ska kunna användas som servernyheter.</p>
      </div>

      <form onSubmit={save} className="card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl font-black">{editing ? 'Edit changelog' : 'Ny changelog'}</h2>
          {editing && <button type="button" className="btn-soft" onClick={reset}>Avbryt</button>}
        </div>
        {error && <ErrorBox message={error} />}
        <div className="grid gap-4 md:grid-cols-[180px_1fr]">
          <Field label="Version" value={form.version} onChange={(v) => setForm({ ...form, version: v })} />
          <Field label="Titel" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
        </div>
        <TextArea label="Ändringar" value={form.body} onChange={(v) => setForm({ ...form, body: v })} rows={7} />
        <label className="flex w-fit items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-bold light:border-slate-200 light:bg-slate-50">
          <input type="checkbox" checked={form.is_public} onChange={(e) => setForm({ ...form, is_public: e.target.checked })} />
          Publik changelog
        </label>
        <button className="btn-primary"><Send size={18} /> {editing ? 'Spara' : 'Skapa changelog'}</button>
      </form>

      <div className="grid gap-3">
        {entries.length === 0 && <div className="card text-slate-400">Ingen changelog än.</div>}
        {entries.map((entry) => (
          <div className="card" key={entry.id}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {entry.version && <span className="rounded-full bg-blue-500/15 px-3 py-1 text-xs font-black text-blue-300 light:text-blue-700">{entry.version}</span>}
                  {entry.is_public ? <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-black text-emerald-300 light:text-emerald-700">Publik</span> : <span className="rounded-full bg-slate-500/15 px-3 py-1 text-xs font-black text-slate-300 light:text-slate-700">Intern</span>}
                </div>
                <h2 className="mt-3 text-2xl font-black">{entry.title}</h2>
                <p className="mt-2 whitespace-pre-wrap leading-7 text-slate-300 light:text-slate-700">{entry.body}</p>
                <p className="mt-3 text-xs text-slate-500">{formatDate(entry.updated_at || entry.created_at)} • {entry.global_name || entry.username || 'Dev'}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="btn-soft" onClick={() => edit(entry)}><PenLine size={16} /> Redigera</button>
                <button className="btn-soft" onClick={() => remove(entry.id)}>Ta bort</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DevNotesPage() {
  const [notes, setNotes] = useState([]);
  const [form, setForm] = useState({ title: '', body: '', pinned: false });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/api/dev/notes').then((data) => setNotes(data.notes || []));
  useEffect(() => { load(); }, []);

  const reset = () => {
    setForm({ title: '', body: '', pinned: false });
    setEditing(null);
    setError('');
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const path = editing ? `/api/dev/notes/${editing}` : '/api/dev/notes';
      await api(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) });
      reset();
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const edit = (note) => {
    setEditing(note.id);
    setForm({ title: note.title || '', body: note.body || '', pinned: Boolean(note.pinned) });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (id) => {
    if (!(await requestPortalConfirm({
      title: 'Ta bort dev note',
      message: 'Ta bort denna dev note?',
      confirmText: 'Ta bort',
      tone: 'danger'
    }))) return;
    await api(`/api/dev/notes/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Utveckling</p>
        <h1 className="mt-2 text-4xl font-black">Utvecklaranteckningar</h1>
        <p className="mt-2 text-slate-400">Interna anteckningar för utvecklare. Bra för idéer, kom ihåg-listor och information som inte ska visas för spelare.</p>
      </div>

      <form onSubmit={save} className="card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl font-black">{editing ? 'Edit note' : 'Ny note'}</h2>
          {editing && <button type="button" className="btn-soft" onClick={reset}>Avbryt</button>}
        </div>
        {error && <ErrorBox message={error} />}
        <Field label="Titel" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
        <TextArea label="Anteckning" value={form.body} onChange={(v) => setForm({ ...form, body: v })} rows={7} />
        <label className="flex w-fit items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-bold light:border-slate-200 light:bg-slate-50">
          <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
          Fäst note högst upp
        </label>
        <button className="btn-primary"><Send size={18} /> {editing ? 'Spara' : 'Skapa note'}</button>
      </form>

      <div className="grid gap-3 lg:grid-cols-2">
        {notes.length === 0 && <div className="card text-slate-400 lg:col-span-2">Inga utvecklaranteckningar ännu.</div>}
        {notes.map((note) => (
          <div className={`card ${note.pinned ? 'border-blue-400/30 bg-blue-500/10' : ''}`} key={note.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {note.pinned ? <span className="rounded-full bg-blue-500/15 px-3 py-1 text-xs font-black text-blue-300 light:text-blue-700">Fäst</span> : null}
                  <span className="text-xs text-slate-500">{formatDate(note.updated_at || note.created_at)}</span>
                </div>
                <h2 className="mt-3 text-2xl font-black">{note.title}</h2>
                <p className="mt-2 whitespace-pre-wrap leading-7 text-slate-300 light:text-slate-700">{note.body}</p>
                <p className="mt-3 text-xs text-slate-500">{note.global_name || note.username || 'Dev'}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button className="rounded-xl p-2 text-slate-500 transition hover:bg-blue-500/10 hover:text-blue-300" onClick={() => edit(note)} title="Redigera"><PenLine size={16} /></button>
                <button className="rounded-xl p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-300" onClick={() => remove(note.id)} title="Ta bort">×</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StaffSearch({ navigate }) {
  const [query, setQuery] = useState('');
  const [data, setData] = useState({ players: [], tickets: [] });
  const [loading, setLoading] = useState(false);
  const [openPlayerId, setOpenPlayerId] = useState(null);
  const [moderationForms, setModerationForms] = useState({});
  const [moderationBusy, setModerationBusy] = useState('');
  const [moderationMessage, setModerationMessage] = useState('');
  const [moderationError, setModerationError] = useState('');
  const [playerNotes, setPlayerNotes] = useState({});
  const [playerNoteForms, setPlayerNoteForms] = useState({});
  const [playerNotesBusy, setPlayerNotesBusy] = useState('');
  const [playerNotesError, setPlayerNotesError] = useState('');

  const refreshSearch = async () => {
    const value = query.trim();
    if (value.length < 2 && !/^\d+$/.test(value)) return;
    const result = await api(`/api/staff/search?q=${encodeURIComponent(value)}`);
    setData(result);
  };

  useEffect(() => {
    if (query.trim().length < 2 && !/^\d+$/.test(query.trim())) {
      setData({ players: [], tickets: [] });
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      api(`/api/staff/search?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then(setData)
        .catch((err) => {
          if (err.name !== 'AbortError') setData({ players: [], tickets: [] });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    if (!openPlayerId || playerNotes[openPlayerId]) return;
    let cancelled = false;
    setPlayerNotesBusy(`load:${openPlayerId}`);
    setPlayerNotesError('');
    api(`/api/staff/players/${openPlayerId}/notes`)
      .then((result) => {
        if (!cancelled) {
          setPlayerNotes((current) => ({ ...current, [openPlayerId]: result.notes || [] }));
        }
      })
      .catch((err) => {
        if (!cancelled) setPlayerNotesError(err.message);
      })
      .finally(() => {
        if (!cancelled) setPlayerNotesBusy('');
      });
    return () => {
      cancelled = true;
    };
  }, [openPlayerId, playerNotes]);

  const moderationFormFor = (playerId) => moderationForms[playerId] || { kind: 'warning', reason: '' };

  const updateModerationForm = (playerId, patch) => {
    setModerationForms((current) => ({
      ...current,
      [playerId]: { ...moderationFormFor(playerId), ...patch }
    }));
    setModerationError('');
    setModerationMessage('');
  };

  const submitModeration = async (event, player) => {
    event.preventDefault();
    if (!player?.id || moderationBusy) return;
    const form = moderationFormFor(player.id);
    const reason = String(form.reason || '').trim();
    setModerationError('');
    setModerationMessage('');
    if (reason.length < 20) {
      setModerationError('Anledningen måste vara minst 20 tecken.');
      return;
    }
    const busyKey = `${player.id}:${form.kind}`;
    setModerationBusy(busyKey);
    try {
      if (form.kind === 'ban') {
        const name = player.global_name || player.username || 'spelaren';
        const confirmationToken = await confirmSensitiveAction(
          'discord-ban',
          player.id,
          `Banna ${name} från Discord?\n\nAnledning: ${reason}`
        );
        if (!confirmationToken) return;
        await api('/api/staff/bans', {
          method: 'POST',
          body: JSON.stringify({ userId: player.id, reason, confirmationToken })
        });
        setModerationMessage(`${name} bannades och åtgärden loggades.`);
      } else {
        await api('/api/staff/warnings', {
          method: 'POST',
          body: JSON.stringify({ userId: player.id, kind: form.kind, reason })
        });
        setModerationMessage(`${form.kind === 'strike' ? 'Strike' : 'Varning'} sparades för ${player.global_name || player.username}.`);
      }
      setModerationForms((current) => ({
        ...current,
        [player.id]: { kind: form.kind, reason: '' }
      }));
      await refreshSearch();
    } catch (err) {
      setModerationError(err.message);
    } finally {
      setModerationBusy('');
    }
  };

  const submitPlayerNote = async (event, player) => {
    event.preventDefault();
    if (!player?.id || playerNotesBusy) return;
    const body = String(playerNoteForms[player.id] || '').trim();
    setPlayerNotesError('');
    if (body.length < 2) {
      setPlayerNotesError('Anteckningen måste vara minst 2 tecken.');
      return;
    }
    setPlayerNotesBusy(`save:${player.id}`);
    try {
      const result = await api(`/api/staff/players/${player.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ body })
      });
      setPlayerNotes((current) => ({
        ...current,
        [player.id]: [result.note, ...(current[player.id] || [])]
      }));
      setPlayerNoteForms((current) => ({ ...current, [player.id]: '' }));
      await refreshSearch();
    } catch (err) {
      setPlayerNotesError(err.message);
    } finally {
      setPlayerNotesBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Personalregister</p>
        <h1 className="mt-2 text-4xl font-black">Global sökning</h1>
        <p className="mt-2 text-slate-400">Sök på Discord-ID, Discord-namn, karaktär, ärendenummer eller titel. Öppna en spelare för att skriva anteckning, lägga varning, strike eller Discord-ban.</p>
      </div>
      <div className="card">
        <div className="flex items-center gap-3 rounded-2xl bg-white/5 px-4">
          <Search className="text-slate-500" size={20} />
          <input autoFocus className="w-full bg-transparent py-4 outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Skriv minst två tecken..." />
        </div>
      </div>
      {loading && <LoadingCard />}
      {!loading && (query.trim().length >= 2 || /^\d+$/.test(query.trim())) && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="card">
            <h2 className="text-xl font-black">Spelare ({data.players.length})</h2>
            <div className="mt-4 space-y-2">
              {data.players.map((player) => (
                <div key={player.id} className="overflow-hidden rounded-2xl bg-white/5">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-4 p-4 text-left transition hover:bg-white/5"
                    aria-expanded={openPlayerId === player.id}
                    onClick={() => setOpenPlayerId(openPlayerId === player.id ? null : player.id)}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-black">{player.global_name || player.username}</p>
                        {player.online && <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-300">Ansluten</span>}
                      </div>
                      <p className="mt-1 text-sm text-blue-300">{player.character_name || player.citizen_id || 'Ingen karaktär'}</p>
                      <p className="mt-2 text-xs text-slate-500">{player.warning_count} varningar/strikes · {player.ban_count} bans · {player.staff_note_count || 0} anteckningar</p>
                    </div>
                    <ChevronRight className={`shrink-0 text-blue-300 transition-transform ${openPlayerId === player.id ? 'rotate-90' : ''}`} size={20} />
                  </button>
                  {openPlayerId === player.id && (
                    <div className="border-t border-white/10 p-4 light:border-slate-200">
                      <div className="grid gap-3">
                        {[
                          ['Discord-ID', player.discord_id],
                          ['Discord-namn', player.username],
                          ['FiveM server-ID', player.source],
                          ['FiveM/Cfx-ID', player.fivem_id],
                          ['Licens', player.license_id],
                          ['License 2', player.license2_id],
                          ['Steam-ID', player.steam_id],
                          ['Qbox Citizen ID', player.citizen_id],
                          ['Senast online i FiveM', player.last_fivem_seen_at
                            ? `${formatDate(player.last_fivem_seen_at)}${player.online ? ' · Ansluten nu' : ''}`
                            : 'Aldrig'],
                          ['Senast aktiv på webbsidan', player.last_web_seen_at
                            ? `${formatDate(player.last_web_seen_at)}${player.web_online ? ' · Ansluten nu' : ''}`
                            : 'Aldrig']
                        ].map(([label, value]) => (
                          <div className="rounded-xl border border-white/10 bg-slate-950/25 px-3 py-2 light:border-slate-200 light:bg-white" key={label}>
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{label}</p>
                            <p className="mt-1 break-all select-all text-sm font-semibold text-slate-200 light:text-slate-800">{value || 'Saknas'}</p>
                          </div>
                        ))}
                      </div>
                      {player.discord_id && (
                        <a className="btn-soft mt-3 w-full justify-center" href={`https://discord.com/users/${player.discord_id}`} target="_blank" rel="noreferrer">
                          Öppna Discord-profil
                        </a>
                      )}
                      <button className="btn-primary mt-2 w-full justify-center" onClick={() => navigate(`/admin/players/${player.id}`)}>
                        Visa full spelarprofil
                      </button>
                      <form onSubmit={(event) => submitPlayerNote(event, player)} className="mt-4 rounded-2xl border border-cyan-400/20 bg-cyan-500/5 p-4 light:border-cyan-200 light:bg-cyan-50/60">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-black uppercase tracking-widest text-cyan-300 light:text-cyan-700">Staffanteckningar</p>
                            <h3 className="mt-1 font-black">Anteckning om spelaren</h3>
                          </div>
                          <span className="rounded-full bg-cyan-400/10 px-3 py-1 text-xs font-black text-cyan-200 light:text-cyan-700">
                            {(playerNotes[player.id] || []).length || player.staff_note_count || 0} st
                          </span>
                        </div>
                        {playerNotesError && <div className="mt-3 rounded-2xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm font-bold text-red-200 light:text-red-700">{playerNotesError}</div>}
                        <textarea
                          className="input mt-3 min-h-[90px]"
                          maxLength={2000}
                          value={playerNoteForms[player.id] || ''}
                          onChange={(event) => {
                            setPlayerNoteForms((current) => ({ ...current, [player.id]: event.target.value }));
                            setPlayerNotesError('');
                          }}
                          placeholder="Skriv intern anteckning om spelaren..."
                        />
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs font-bold text-slate-500">{String(playerNoteForms[player.id] || '').trim().length}/2000 tecken</p>
                          <LoadingButton
                            className="btn-soft"
                            loading={playerNotesBusy === `save:${player.id}`}
                            loadingText="Sparar..."
                          >
                            <StickyNote size={17} /> Spara anteckning
                          </LoadingButton>
                        </div>
                        <div className="mt-4 space-y-2">
                          {playerNotesBusy === `load:${player.id}` && <p className="text-sm text-slate-400">Laddar anteckningar...</p>}
                          {(playerNotes[player.id] || []).slice(0, 5).map((note) => (
                            <div key={note.id} className="rounded-2xl border border-white/10 bg-slate-950/25 p-3 light:border-slate-200 light:bg-white">
                              <p className="whitespace-pre-wrap text-sm text-slate-200 light:text-slate-800">{note.body}</p>
                              <p className="mt-2 text-xs text-slate-500">
                                {note.author_global_name || note.author_username || 'Staff'} · {formatDate(note.created_at)}
                              </p>
                            </div>
                          ))}
                          {playerNotes[player.id] && playerNotes[player.id].length === 0 && (
                            <p className="text-sm text-slate-400">Inga anteckningar ännu.</p>
                          )}
                        </div>
                      </form>
                      <form onSubmit={(event) => submitModeration(event, player)} className="mt-4 rounded-2xl border border-white/10 bg-slate-950/25 p-4 light:border-slate-200 light:bg-white">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-black uppercase tracking-widest text-red-300">Moderering</p>
                            <h3 className="mt-1 font-black">Ny åtgärd</h3>
                          </div>
                          <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-black text-slate-300 light:bg-slate-100 light:text-slate-600">
                            {player.warning_count} varningar/strikes · {player.ban_count} bans
                          </span>
                        </div>
                        {(moderationError || moderationMessage) && (
                          <div className={`mt-3 rounded-2xl border px-3 py-2 text-sm font-bold ${
                            moderationError
                              ? 'border-red-400/30 bg-red-500/10 text-red-200 light:text-red-700'
                              : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200 light:text-emerald-700'
                          }`}>
                            {moderationError || moderationMessage}
                          </div>
                        )}
                        <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr]">
                          <label className="block">
                            <span className="label">Typ</span>
                            <select
                              className="input"
                              value={moderationFormFor(player.id).kind}
                              onChange={(event) => updateModerationForm(player.id, { kind: event.target.value })}
                            >
                              <option value="warning">Varning</option>
                              <option value="strike">Strike</option>
                              <option value="ban">Discord-ban</option>
                            </select>
                          </label>
                          <label className="block">
                            <span className="label">Anledning</span>
                            <textarea
                              className="input min-h-[96px]"
                              minLength={20}
                              maxLength={2000}
                              required
                              value={moderationFormFor(player.id).reason}
                              onChange={(event) => updateModerationForm(player.id, { reason: event.target.value })}
                              placeholder="Skriv tydlig anledning..."
                            />
                          </label>
                        </div>
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <p className={`text-xs font-bold ${moderationFormFor(player.id).reason.trim().length >= 20 ? 'text-emerald-300' : 'text-slate-500'}`}>
                            {moderationFormFor(player.id).reason.trim().length}/20 tecken
                          </p>
                          <LoadingButton
                            className={moderationFormFor(player.id).kind === 'ban' ? 'btn-primary bg-red-400 text-slate-950 hover:bg-red-300' : 'btn-primary'}
                            loading={moderationBusy === `${player.id}:${moderationFormFor(player.id).kind}`}
                            loadingText={moderationFormFor(player.id).kind === 'ban' ? 'Bannar...' : 'Sparar...'}
                          >
                            <AlertTriangle size={17} />
                            {moderationFormFor(player.id).kind === 'ban' ? 'Banna spelare' : 'Spara åtgärd'}
                          </LoadingButton>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              ))}
              {!data.players.length && <p className="text-slate-400">Inga spelare hittades.</p>}
            </div>
          </div>
          <div className="card">
            <h2 className="text-xl font-black">Ärenden ({data.tickets.length})</h2>
            <div className="mt-4 space-y-2">
              {data.tickets.map((ticket) => (
                <button key={ticket.id} className="w-full rounded-2xl bg-white/5 p-4 text-left hover:bg-white/10" onClick={() => navigate(`/tickets/${ticket.id}`)}>
                  <p className="text-sm font-black text-blue-300">#{ticket.id} · {categoryLabels[ticket.category] || ticket.category}</p>
                  <p className="mt-1 font-black">{ticket.title}</p>
                  <p className="mt-1 text-xs text-slate-500">{ticket.global_name || ticket.username} · {statusLabels[ticket.status]}</p>
                </button>
              ))}
              {!data.tickets.length && <p className="text-slate-400">Inga ärenden hittades.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StaffPlayerProfile({ playerId, navigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api(`/api/staff/players/${playerId}`).then(setData).catch((err) => setError(err.message));
  }, [playerId]);
  if (error) return <ErrorBox message={error} />;
  if (!data) return <LoadingCard />;
  const { player, applications, tickets, warnings, bans } = data;
  const profileRole = roleStyles[player.displayRole] || roleStyles.applicant;
  const identityRows = [
    ['Discord-ID', player.discord_id],
    ['Discord-namn', player.username],
    ['FiveM server-ID', player.source],
    ['FiveM/Cfx-ID', player.fivem_id],
    ['Licens', player.license_id],
    ['License 2', player.license2_id],
    ['Steam-ID', player.steam_id],
    ['Qbox Citizen ID', player.citizen_id],
    ['Senast FiveM', player.last_fivem_seen_at ? formatDate(player.last_fivem_seen_at) : 'Aldrig'],
    ['Senast webben', player.last_web_seen_at ? formatDate(player.last_web_seen_at) : 'Aldrig']
  ];
  return (
    <div className="space-y-5">
      <button className="btn-soft" onClick={() => navigate('/admin/search')}><ChevronLeft size={17} /> Till sökningen</button>
      <div className="card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <PrivacyImage
            src={player.avatar
              ? `https://cdn.discordapp.com/avatars/${player.discord_id}/${player.avatar}.png?size=128`
              : `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(player.global_name || player.username)}`}
            alt=""
            className="h-20 w-20 rounded-2xl object-cover"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-black">{player.global_name || player.username}</h1>
              {player.online && <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-black text-emerald-300">ANSLUTEN</span>}
              <span className={`${profileRole.className} role-tag !mt-0`}>{profileRole.label}</span>
            </div>
            <p className="mt-2 text-slate-400">{player.jobLabel || player.job || 'Ingen aktiv karaktär online'}</p>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="text-xl font-black">Identiteter</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {identityRows.map(([label, value]) => (
            <div className="rounded-xl bg-white/5 p-3 light:bg-slate-50" key={label}>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{label}</p>
              <p className="mt-1 break-all select-all text-sm font-semibold">{value || 'Saknas'}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="card">
          <h2 className="text-xl font-black">Ansökningar ({applications.length})</h2>
          <div className="mt-4 space-y-2">
            {applications.map((item) => (
              <div className="rounded-xl bg-white/5 p-3 light:bg-slate-50" key={item.id}>
                <p className="font-black">{item.character_name || 'Namnlös karaktär'}</p>
                <p className="mt-1 text-xs text-slate-500">{statusLabels[item.status] || item.status} · {formatDate(item.created_at)}</p>
                {item.admin_note && <p className="mt-2 text-sm text-slate-400">{item.admin_note}</p>}
              </div>
            ))}
            {!applications.length && <p className="text-sm text-slate-400">Inga ansökningar.</p>}
          </div>
        </div>
        <div className="card">
          <h2 className="text-xl font-black">Ärenden ({tickets.length})</h2>
          <div className="mt-4 space-y-2">
            {tickets.map((ticket) => (
              <button className="w-full rounded-xl bg-white/5 p-3 text-left hover:bg-white/10 light:bg-slate-50" key={ticket.id} onClick={() => navigate(`/tickets/${ticket.id}`)}>
                <p className="font-black">#{ticket.id} · {ticket.title}</p>
                <p className="mt-1 text-xs text-slate-500">{categoryLabels[ticket.category] || ticket.category} · {statusLabels[ticket.status] || ticket.status}</p>
              </button>
            ))}
            {!tickets.length && <p className="text-sm text-slate-400">Inga ärenden.</p>}
          </div>
        </div>
        <div className="card">
          <h2 className="text-xl font-black">Varningar & strikes ({warnings.length})</h2>
          <div className="mt-4 space-y-3">
            {warnings.map((warning) => (
              <div className="rounded-xl bg-white/5 p-3 light:bg-slate-50" key={warning.id}>
                <p className="font-black uppercase text-amber-300">{warning.kind}</p>
                <p className="mt-2 text-sm">{warning.reason}</p>
                <p className="mt-2 text-xs text-slate-500">{warning.author_name} · {formatDate(warning.created_at)}</p>
                <ModerationEvidence images={warning.evidence} />
              </div>
            ))}
            {!warnings.length && <p className="text-sm text-slate-400">Inga varningar eller strikes.</p>}
          </div>
        </div>
        <div className="card">
          <h2 className="text-xl font-black">Discord-bans ({bans.length})</h2>
          <div className="mt-4 space-y-3">
            {bans.map((ban) => (
              <div className="rounded-xl bg-white/5 p-3 light:bg-slate-50" key={ban.id}>
                <p className={`font-black uppercase ${ban.status === 'success' ? 'text-red-300' : 'text-amber-300'}`}>{ban.status}</p>
                <p className="mt-2 text-sm">{ban.reason}</p>
                <p className="mt-2 text-xs text-slate-500">{ban.author_name} · {formatDate(ban.created_at)}</p>
                <ModerationEvidence images={ban.evidence} />
              </div>
            ))}
            {!bans.length && <p className="text-sm text-slate-400">Inga bans.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function AppealsPage() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ kind: 'warning', referenceId: '', reason: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const load = () => api('/api/appeals').then(setData);
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!data) return;
    setForm((current) => {
      const currentReferences = current.kind === 'ban' ? data.bans : data.warnings;
      if (currentReferences.some((item) => String(item.id) === String(current.referenceId))) return current;
      if (currentReferences.length > 0) {
        return { ...current, referenceId: String(currentReferences[0].id) };
      }
      const fallbackKind = current.kind === 'ban' ? 'warning' : 'ban';
      const fallbackReferences = fallbackKind === 'ban' ? data.bans : data.warnings;
      if (fallbackReferences.length > 0) {
        return { ...current, kind: fallbackKind, referenceId: String(fallbackReferences[0].id) };
      }
      return { ...current, referenceId: '' };
    });
  }, [data, form.kind]);
  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const nextErrors = {};
    if (!form.referenceId) nextErrors.referenceId = 'Det finns ingen åtgärd vald att överklaga.';
    if (form.reason.trim().length < 20) nextErrors.reason = 'Skriv minst 20 tecken om varför beslutet ska ändras.';
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors);
      setError('');
      return;
    }
    setError('');
    setFieldErrors({});
    setNotice('');
    setSaving(true);
    try {
      await api('/api/appeals', { method: 'POST', body: JSON.stringify(form) });
      setForm({ ...form, referenceId: '', reason: '' });
      await load();
      setNotice('Överklagandet skickades till personalen.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  if (!data) return <LoadingCard />;
  const references = form.kind === 'ban' ? data.bans : data.warnings;
  const hasReferences = data.warnings.length > 0 || data.bans.length > 0;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div><p className="text-sm font-bold uppercase tracking-widest text-blue-300">Moderation</p><h1 className="mt-2 text-4xl font-black">Överklaganden</h1></div>
      <form className="card space-y-4" onSubmit={submit} noValidate>
        {error && <ErrorBox message={error} />}
        {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}
        <label className="block">
          <span className="label">Typ av åtgärd</span>
          <select
            className="input"
            value={form.kind}
            onChange={(event) => {
              setForm({ ...form, kind: event.target.value, referenceId: '' });
              setFieldErrors({});
            }}
          >
            <option value="warning" disabled={!data.warnings.length}>Varning eller strike ({data.warnings.length})</option>
            <option value="ban" disabled={!data.bans.length}>Discord-ban ({data.bans.length})</option>
          </select>
        </label>
        <label className="block">
          <span className="label">Åtgärd att överklaga</span>
          <select
            className={`input ${fieldErrors.referenceId ? 'border-red-400/60' : ''}`}
            value={form.referenceId}
            disabled={!references.length}
            onChange={(event) => {
              setForm({ ...form, referenceId: event.target.value });
              setFieldErrors((current) => ({ ...current, referenceId: '' }));
            }}
          >
            {!references.length && <option value="">Inga åtgärder av denna typ</option>}
            {references.map((item) => (
              <option key={item.id} value={item.id}>
                #{item.id} · {item.kind === 'strike' ? 'Strike' : item.kind === 'warning' ? 'Varning' : 'Discord-ban'} · {item.reason}
              </option>
            ))}
          </select>
          {fieldErrors.referenceId && <p className="mt-2 text-sm font-bold text-red-300">{fieldErrors.referenceId}</p>}
        </label>
        <div>
          <TextArea
            label="Varför ska beslutet ändras? (minst 20 tecken)"
            value={form.reason}
            onChange={(reason) => {
              setForm({ ...form, reason });
              setFieldErrors((current) => ({ ...current, reason: '' }));
            }}
            rows={6}
          />
          {fieldErrors.reason && <p className="mt-2 text-sm font-bold text-red-300">{fieldErrors.reason}</p>}
        </div>
        {!hasReferences && (
          <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-sm text-amber-200">
            Du har inga varningar, strikes eller Discord-bans som kan överklagas.
          </div>
        )}
        <LoadingButton disabled={!hasReferences} loading={saving} loadingText="Skickar överklagande..." className="btn-primary"><Send size={18} /> Skicka överklagande</LoadingButton>
      </form>
      <div className="space-y-3">
        {data.appeals.map((appeal) => (
          <div className="card" key={appeal.id}>
            <div className="flex justify-between gap-3"><h2 className="font-black">#{appeal.id} · {appeal.kind}</h2><span className="text-sm text-blue-300">{appeal.status}</span></div>
            <p className="mt-3 whitespace-pre-wrap text-slate-300">{appeal.reason}</p>
            {appeal.staff_reply && <p className="mt-3 rounded-2xl bg-white/5 p-3 text-sm"><b>Personal:</b> {appeal.staff_reply}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function StaffAppeals() {
  const [appeals, setAppeals] = useState([]);
  const [replies, setReplies] = useState({});
  const [reviewingId, setReviewingId] = useState(null);
  const load = () => api('/api/staff/appeals').then((data) => setAppeals(data.appeals));
  useEffect(() => { load(); }, []);
  const review = async (id, status) => {
    if (reviewingId !== null) return;
    setReviewingId(id);
    try {
      await api(`/api/staff/appeals/${id}`, { method: 'PATCH', body: JSON.stringify({ status, staffReply: replies[id] || '' }) });
      await load();
    } finally {
      setReviewingId(null);
    }
  };
  return (
    <div className="space-y-5">
      <div><p className="text-sm font-bold uppercase tracking-widest text-blue-300">Personal</p><h1 className="mt-2 text-4xl font-black">Överklaganden</h1></div>
      {appeals.map((appeal) => (
        <div className="card" key={appeal.id}>
          <div className="flex flex-wrap justify-between gap-2"><h2 className="text-xl font-black">{appeal.global_name || appeal.username} · #{appeal.reference_id}</h2><span className="text-sm font-bold text-blue-300">{appeal.status}</span></div>
          <p className="mt-1 text-xs text-slate-500">{appeal.discord_id} · {appeal.kind}</p>
          <p className="mt-4 whitespace-pre-wrap">{appeal.reason}</p>
          {appeal.status === 'pending' ? (
            <div className="mt-4 space-y-3">
              <textarea className="input min-h-24" placeholder="Svar till spelaren, minst 10 tecken" value={replies[appeal.id] || ''} onChange={(event) => setReplies({ ...replies, [appeal.id]: event.target.value })} />
              <div className="flex gap-2">
                <LoadingButton loading={reviewingId === appeal.id} loadingText="Sparar..." className="btn-primary" onClick={() => review(appeal.id, 'approved')}>Godkänn</LoadingButton>
                <button className="btn-soft" disabled={reviewingId !== null} onClick={() => review(appeal.id, 'denied')}>Neka</button>
              </div>
            </div>
          ) : <p className="mt-4 rounded-2xl bg-white/5 p-3 text-sm">{appeal.staff_reply}</p>}
        </div>
      ))}
      {!appeals.length && <div className="card text-slate-400">Inga överklaganden ännu.</div>}
    </div>
  );
}

function MaintenancePage({ refresh }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => { api('/api/maintenance').then((data) => setEnabled(data.enabled)).finally(() => setBusy(false)); }, []);
  const toggle = async () => {
    setBusy(true);
    const data = await api('/api/maintenance', { method: 'PUT', body: JSON.stringify({ enabled: !enabled }) });
    setEnabled(data.enabled);
    await refresh();
    setBusy(false);
  };
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div><p className="text-sm font-bold uppercase tracking-widest text-amber-300">Utveckling</p><h1 className="mt-2 text-4xl font-black">Underhållsläge</h1></div>
      <div className={`card ${enabled ? 'border-amber-400/40 bg-amber-500/10' : ''}`}>
        <Wrench size={36} className={enabled ? 'text-amber-300' : 'text-blue-300'} />
        <h2 className="mt-4 text-2xl font-black">{enabled ? 'Underhåll är aktivt' : 'Portalen är öppen'}</h2>
        <p className="mt-2 text-slate-400">När läget är aktivt kan endast utvecklare/ägare använda portalen och ansluta genom FiveM-kön.</p>
        <button disabled={busy} className={enabled ? 'btn-soft mt-6' : 'btn-primary mt-6'} onClick={toggle}>{enabled ? 'Stäng av underhåll' : 'Aktivera underhåll'}</button>
      </div>
    </div>
  );
}

function DevSystemStatus() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [channelsState, setChannelsState] = useState({ loading: true, channels: [], error: '' });

  const load = async () => {
    setLoading(true);
    try {
      setStatus(await api('/api/dev/system-status'));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void load();
    const timer = window.setInterval(refreshVisible, 15_000);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, []);

  const runTest = async (kind) => {
    if (kind === 'critical' && !(await requestPortalConfirm({
      title: 'Kritisk testnotis',
      message: 'Detta skickar tre testmeddelanden och taggar @everyone. Fortsätta?',
      confirmText: 'Skicka test',
      tone: 'danger'
    }))) return;
    setTesting(kind);
    setError('');
    setNotice('');
    try {
      const result = await api('/api/dev/system-tests', {
        method: 'POST',
        body: JSON.stringify({ kind })
      });
      setNotice(`Testet skickades till <#${result.channelId}> och raderas automatiskt efter ${result.deleteAfterSeconds || 60} sekunder.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setTesting('');
    }
  };

  const formatUptime = (seconds) => {
    const total = Number(seconds || 0);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    return `${hours} h ${minutes} min`;
  };
  const cards = status ? [
    { title: 'Portal', ok: status.portal?.ok, detail: `Upptid ${formatUptime(status.portal?.uptimeSeconds)}`, icon: Activity },
    { title: 'Discord-bot', ok: status.bot?.ok, detail: status.bot?.ok ? status.bot.name : status.bot?.error, icon: Send },
    { title: 'Databas', ok: status.database?.ok, detail: status.database?.ok ? `${Math.max(1, Math.round(Number(status.database.sizeBytes || 0) / 1024))} KB` : status.database?.error, icon: Server },
    { title: 'Felövervakning', ok: status.errorMonitoring?.ok, detail: status.errorMonitoring?.detail, icon: AlertCircle },
    { title: 'FiveM-server', ok: status.fiveM?.ok, detail: status.fiveM?.ok ? `${status.fiveM.players}/${status.fiveM.maxPlayers || '?'} spelare` : status.fiveM?.error || 'Servern svarar inte', icon: Radio },
    { title: 'Livekarta', ok: status.liveMap?.ok, detail: status.liveMap?.ok ? `${status.liveMap.players} kartspelare · ${status.liveMap.ageSeconds ?? 0}s sedan` : status.liveMap?.error || 'Ingen aktuell snapshot', icon: MapPinned },
    { title: 'Senaste backup', ok: status.backup?.ok, detail: status.backup?.created_at ? formatDate(status.backup.created_at) : status.backup?.error, icon: Server }
  ] : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Utveckling · Drift</p>
          <h1 className="mt-2 text-4xl font-black">Systemstatus</h1>
          <p className="mt-2 text-slate-400">Portal, bot, databas, FiveM och backupstatus uppdateras var 15:e sekund.</p>
        </div>
        <button className="btn-soft shrink-0" disabled={loading} onClick={load}>
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} /> Uppdatera
        </button>
      </div>
      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm text-emerald-200">{notice}</div>}
      {loading && !status ? <LoadingCard /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ title, ok, detail, icon: Icon }) => (
            <div className={`card border ${ok ? 'border-emerald-400/25' : 'border-red-400/30'}`} key={title}>
              <Icon size={28} className={ok ? 'text-emerald-300' : 'text-red-300'} />
              <div className="mt-4 flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-red-400'}`} />
                <h2 className="font-black">{title}</h2>
              </div>
              <p className="mt-2 break-words text-sm text-slate-400">{detail || 'Okänd status'}</p>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <h2 className="text-xl font-black">Testa Discord-meddelanden</h2>
        <p className="mt-1 text-sm text-slate-400">Testmeddelanden raderas automatiskt efter en minut. Högst tio tester per timme och utvecklare.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {[
            ['warning', 'Testa orange alert'],
            ['critical', 'Testa kritisk alert'],
            ['announcement', 'Testa annonsering'],
            ['update', 'Testa uppdatering']
          ].map(([kind, label]) => (
            <button className={kind === 'critical' ? 'btn-primary' : 'btn-soft'} disabled={Boolean(testing)} onClick={() => runTest(kind)} key={kind}>
              {testing === kind && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
              {testing === kind ? 'Skickar...' : label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function FivemConfigsPage({ user }) {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState('');
  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [fileLoading, setFileLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadList = async () => {
    setLoading(true);
    try {
      const result = await api('/api/dev/fivem-configs');
      setData(result);
      setError('');
      if (!selected) {
        const firstReadable = (result.configs || []).find((config) => config.readable)?.name || result.devConfigFile || '';
        setSelected(firstReadable);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadFile = async (name) => {
    if (!name) return;
    setFileLoading(true);
    setNotice('');
    try {
      const result = await api(`/api/dev/fivem-configs/${encodeURIComponent(name)}`);
      setContent(result.content || '');
      setOriginalContent(result.content || '');
      setChangeSummary('');
      setReason('');
      setError('');
    } catch (err) {
      setContent('');
      setOriginalContent('');
      setError(err.message);
    } finally {
      setFileLoading(false);
    }
  };

  useEffect(() => { void loadList(); }, []);
  useEffect(() => { if (selected) void loadFile(selected); }, [selected]);

  const selectedMeta = useMemo(
    () => (data?.configs || []).find((config) => config.name === selected) || null,
    [data, selected]
  );
  const hasChanges = content !== originalContent;
  const canSave = Boolean(selectedMeta?.editable && hasChanges && changeSummary.trim().length >= 8 && reason.trim().length >= 10);

  const save = async () => {
    if (!selectedMeta?.editable) return;
    if (!hasChanges) {
      setError('Det finns inga ändringar att spara.');
      return;
    }
    if (changeSummary.trim().length < 8 || reason.trim().length < 10) {
      setError('Skriv både vad som ska ändras och varför innan du sparar.');
      return;
    }
    const confirmationToken = await requestTwoFactorConfirmation(
      'fivem-config-save',
      selected,
      `Spara ${selected}? Backup skapas först och ändringen loggas med din anledning.`
    );
    if (!confirmationToken) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/api/dev/fivem-configs/${encodeURIComponent(selected)}`, {
        method: 'PUT',
        body: JSON.stringify({
          content,
          changeSummary,
          reason,
          confirmationToken
        })
      });
      setOriginalContent(content.endsWith('\n') ? content : `${content}\n`);
      setContent(content.endsWith('\n') ? content : `${content}\n`);
      setNotice(`Sparat. Backup skapad: ${result.backupName || 'ingen tidigare fil'}. Ändrade rader: ${result.diff?.changedLines ?? 0}.`);
      setChangeSummary('');
      setReason('');
      await loadList();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const lineStats = selectedMeta?.analysis;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-cyan-300">Utveckling · FiveM</p>
        <h1 className="mt-2 text-4xl font-black">FiveM configs</h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Godkända dev-program låser upp server.cfg som läsbar referens och den säkra dev-configen som skrivbar fil. Owner/Head of Development kan öppna och ändra fler serverfiler.
        </p>
        <p className="mt-2 max-w-3xl text-sm text-amber-200">
          Ändringar skrivs till disk direkt. FiveM använder dem vid nästa serverrestart eller när owner kör relevant exec/refresh i serverkonsolen.
        </p>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}

      {loading && !data ? <LoadingCard /> : (
        <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
          <div className="space-y-4">
            <div className="card">
              <h2 className="text-xl font-black">Config-filer</h2>
              <p className="mt-1 text-sm text-slate-400">
                {data?.canManageAll ? `Aktiv servermapp: ${data.baseDir}` : 'Du ser vad filerna gör, men kan bara öppna dev-safe configen.'}
              </p>
              <div className="mt-4 space-y-3">
                {(data?.configs || []).map((config) => (
                  <button
                    key={config.name}
                    type="button"
                    disabled={!config.readable}
                    onClick={() => setSelected(config.name)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${selected === config.name ? 'border-cyan-300/45 bg-cyan-400/10' : 'border-white/10 bg-white/[0.03] hover:border-cyan-300/25'} ${!config.readable ? 'cursor-not-allowed opacity-55' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-black">{config.label}</p>
                        <p className="mt-1 text-xs font-bold uppercase tracking-widest text-slate-500">{config.scope}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-widest ${config.editable ? 'bg-emerald-500/15 text-emerald-200' : 'bg-slate-500/15 text-slate-400'}`}>
                        {config.editable ? 'Edit' : 'Låst'}
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-slate-400">{config.description}</p>
                    {config.analysis && (
                      <p className="mt-3 text-xs text-slate-500">
                        {config.analysis.activeLines} aktiva rader · {config.analysis.ensures} ensure · {config.analysis.execs} exec
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <h2 className="text-xl font-black">Senaste configändringar</h2>
              <div className="mt-4 space-y-3">
                {(data?.recentChanges || []).length ? data.recentChanges.map((item) => (
                  <div key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-sm font-black">{item.file}</p>
                    <p className="mt-1 text-xs text-slate-400">{item.actor_name} · {formatDate(item.created_at)}</p>
                    <p className="mt-2 text-sm text-slate-300">{item.metadata?.changeSummary || item.summary}</p>
                    {item.metadata?.reason && <p className="mt-1 text-xs text-slate-500">Varför: {item.metadata.reason}</p>}
                  </div>
                )) : <p className="text-sm text-slate-500">Inga configändringar loggade ännu.</p>}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="card">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Vald fil</p>
                  <h2 className="mt-1 text-2xl font-black">{selectedMeta?.label || selected || 'Ingen fil vald'}</h2>
                  <p className="mt-2 text-sm text-slate-400">{selectedMeta?.description}</p>
                  {selectedMeta?.warning && <p className="mt-3 rounded-2xl border border-amber-300/20 bg-amber-500/10 p-3 text-sm font-bold text-amber-100">{selectedMeta.warning}</p>}
                </div>
                <button className="btn-soft shrink-0" disabled={fileLoading || !selected} onClick={() => loadFile(selected)}>
                  <RefreshCw size={17} className={fileLoading ? 'animate-spin' : ''} /> Ladda om
                </button>
              </div>

              {lineStats && (
                <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    ['Rader', lineStats.lines],
                    ['Aktiva', lineStats.activeLines],
                    ['Ensure', lineStats.ensures],
                    ['Stop', lineStats.stops],
                    ['Exec', lineStats.execs],
                    ['Settings', lineStats.settings]
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{label}</p>
                      <p className="mt-1 text-xl font-black">{value}</p>
                    </div>
                  ))}
                </div>
              )}

              <label className="mt-5 block">
                <span className="label">Config-innehåll</span>
                <textarea
                  className="input min-h-[420px] resize-y font-mono text-sm leading-6"
                  value={fileLoading ? 'Laddar fil...' : content}
                  disabled={fileLoading || !selectedMeta?.editable}
                  spellCheck={false}
                  onChange={(event) => setContent(event.target.value)}
                />
              </label>

              {!selectedMeta?.editable && (
                <p className="mt-3 rounded-2xl border border-slate-400/15 bg-slate-500/10 p-3 text-sm text-slate-300">
                  Den här filen är låst för din roll. Be owner/Head of Development om ändringen gäller huvudconfig, secrets eller permissions.
                </p>
              )}
            </div>

            <div className="card">
              <h2 className="text-xl font-black">Ändringsplan innan sparning</h2>
              <p className="mt-1 text-sm text-slate-400">Det här sparas i auditloggen så vi ser vad som ändrades och varför.</p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <TextArea label="Vad ska ändras?" value={changeSummary} onChange={setChangeSummary} required minLength={8} rows={4} />
                <TextArea label="Varför behövs ändringen?" value={reason} onChange={setReason} required minLength={10} rows={4} />
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <LoadingButton className="btn-primary" loading={saving} loadingText="Sparar..." disabled={!canSave} onClick={save}>
                  <BadgeCheck size={17} /> Spara med 2FA
                </LoadingButton>
                <span className={`text-sm font-bold ${hasChanges ? 'text-amber-200' : 'text-slate-500'}`}>
                  {hasChanges ? 'Osparade ändringar' : 'Inga osparade ändringar'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminPage(props) {
  const { path, user } = props;
  const configuredKey = portalPageKeyForPath(path);
  if (configuredKey && path !== '/admin/two-factor' && !canAccessConfiguredPage(user, configuredKey)) {
    const access = configuredPageAccess(user, configuredKey);
    return (
      <AccessCard
        title="Behörighet saknas"
        text={`Owner har ställt in den här sidan till ${PORTAL_ACCESS_LABELS[access.minRole] || access.minRole || 'en högre behörighet'}.`}
      />
    );
  }

  if (path !== '/admin/two-factor' && user?.twoFactorRequiredForInternalTools && !user?.hasTwoFactorEnabled) {
    return (
      <AccessCard
        title="Tvåfaktor krävs"
        text="Staff, admin, owner och utvecklare måste aktivera Authenticator innan interna verktyg kan användas."
        action={(
          <button type="button" className="btn-primary mt-6" onClick={() => props.navigate('/admin/two-factor')}>
            <BadgeCheck size={18} /> Aktivera tvåfaktor
          </button>
        )}
      />
    );
  }

  if (path === '/admin' || path === '/admin/stats') {
    if (!user?.canManageTickets && !user?.canAccessAdmin) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att se administrationspanelen." />;
    return <AdminHome user={user} navigate={props.navigate} />;
  }

  if (path === '/admin/reports') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att hantera spelrapporter." />;
    return <IngameReports />;
  }

  if (path === '/admin/search') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att söka i personalregistret." />;
    return <StaffSearch navigate={props.navigate} />;
  }

  if (path.startsWith('/admin/players/')) {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att se spelarprofiler." />;
    return <StaffPlayerProfile playerId={path.split('/').pop()} navigate={props.navigate} />;
  }

  if (path === '/admin/application-history') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att se ansökningshistorik." />;
    return <ApplicationHistory />;
  }

  if (path === '/admin/appeals') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att hantera överklaganden." />;
    return <StaffAppeals />;
  }

  if (path === '/admin/dev-live-map') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan se livekartan." />;
    return <LivePlayerMap />;
  }

  if (path === '/admin/warnings') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att hantera varningar." />;
    return <StaffWarnings user={user} />;
  }

  if (path === '/admin/staff-notes') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att se interna anteckningar." />;
    return <StaffNotes />;
  }

  if (path === '/admin/dev-tickets') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast ägare och utvecklare kan se buggärenden." />;
    return <TicketsPage {...props} endpoint="/api/dev/tickets" title="Utvecklarärenden" subtitle="Buggrapporter som bara utvecklare kan se och svara på." allowCreate={false} />;
  }

  if (path === '/admin/dev-todo') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast ägare och utvecklare kan se utvecklaruppgifter." />;
    return <DevTodoPage navigate={props.navigate} />;
  }

  if (path === '/admin/owner-gitea') {
    if (!canAccessOwnerTools(user)) return <AccessCard title="Owner krävs" text="Endast ägare och Head of Development kan hantera Gitea-devkonton." />;
    return <DevGiteaPage user={user} />;
  }

  if (path === '/admin/owner-roles') {
    if (!canAccessOwnerTools(user)) return <AccessCard title="Owner krävs" text="Endast ägare och Head of Development kan hantera roller." />;
    return <OwnerRolesPage />;
  }

  if (path === '/admin/owner-discord-bot') {
    if (!canAccessOwnerTools(user)) return <AccessCard title="Owner krävs" text="Endast ägare och Head of Development kan konfigurera Discord-boten." />;
    return <OwnerDiscordBotPage />;
  }

  if (path === '/admin/owner-security') {
    if (!canAccessOwnerTools(user)) return <AccessCard title="Owner krävs" text="Endast ägare och Head of Development kan se säkerhetssidan." />;
    return <DevSessions />;
  }

  if (path === '/admin/owner-tests') {
    if (!canAccessOwnerTools(user)) return <AccessCard title="Owner krävs" text="Endast ägare och Head of Development kan använda testcentret." />;
    return <OwnerTestsPage user={user} navigate={props.navigate} />;
  }

  if (path === '/admin/owner-portal-settings') {
    if (!canAccessOwnerTools(user)) return <AccessCard title="Owner krävs" text="Endast ägare och Head of Development kan ändra portalinställningar." />;
    return <OwnerPortalSettingsPage />;
  }

  if (path === '/admin/dev-gitea') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan se Gitea." />;
    return <DevGiteaPage user={user} />;
  }

  if (path === '/admin/dev-installer') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan begära dev-installer." />;
    return <DevInstallerPage />;
  }

  if (path === '/admin/dev-fivem-configs') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan se FiveM configs." />;
    if (!user?.canAccessFivemConfigs) {
      return (
        <AccessCard
          title="Dev-program krävs"
          text="FiveM configs låses upp när ditt personliga dev-program har blivit godkänt i Discord. Gå till Dev-installer och begär paket först."
        />
      );
    }
    return <FivemConfigsPage user={user} />;
  }

  if (path === '/admin/dev-changelog') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast ägare och utvecklare kan se changelog." />;
    return <DevChangelogPage />;
  }

  if (path === '/admin/dev-notes') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast ägare och utvecklare kan se utvecklaranteckningar." />;
    return <DevNotesPage />;
  }

  if (path === '/admin/dev-backups') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan hantera databasbackuper." />;
    return <DevBackups />;
  }

  if (path === '/admin/dev-sessions') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan hantera aktiva sessioner." />;
    return <DevSessions />;
  }

  if (path === '/admin/dev-audit-log') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan se auditloggen." />;
    return <DevAuditLog />;
  }

  if (path === '/admin/dev-system-status') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan se systemstatus och köra tester." />;
    return <DevSystemStatus />;
  }

  if (path === '/admin/maintenance') {
    if (!user?.canAccessDev) return <AccessCard title="Utvecklarroll krävs" text="Endast utvecklare kan styra underhållsläget." />;
    return <MaintenancePage refresh={props.refresh} />;
  }

  if (path === '/admin/tickets/questions') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att hantera supportfrågor." />;
    return <TicketsPage {...props} endpoint="/api/tickets?scope=staff&category=question" title="Supportfrågor" subtitle="Frågor och supportärenden från spelare. Spelarrapporter ligger i en separat stafflista." allowCreate={false} />;
  }

  if (path === '/admin/tickets/reports') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att hantera spelarrapporter." />;
    return <TicketsPage {...props} endpoint="/api/tickets?scope=staff&category=player_report" title="Spelarrapporter" subtitle="Rapporter om spelare. Supportfrågor ligger i en separat stafflista." allowCreate={false} />;
  }

  if (path === '/admin/tickets') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att hantera ärenden." />;
    return <TicketsPage {...props} endpoint="/api/tickets?scope=staff" title="Alla staffärenden" subtitle="Samlad vy för supportfrågor och spelarrapporter. Buggärenden ligger endast under Utveckling." allowCreate={false} />;
  }

  if (path === '/admin/closed-tickets') {
    if (!user?.canAccessAdmin) return <AccessCard title="Administratörsroll krävs" text="Endast admin och högre kan se arkivet med stängda ärenden." />;
    return <ClosedTicketsArchive navigate={props.navigate} />;
  }

  if (path === '/admin/two-factor') {
    if (!user?.canManageTickets) return <AccessCard title="Personalroll krävs" text="Du saknar behörighet att konfigurera tvåfaktor." />;
    return <AdminTwoFactor refresh={props.refresh} />;
  }

  if (!user?.canAccessAdmin) return <AccessCard title="Administratörsroll krävs" text="Du saknar administratörsbehörighet." />;
  if (path === '/admin/applications') return <AdminApplications />;
  if (path === '/admin/content') return <AdminContent />;
  if (path === '/admin/announcements') return <AdminAnnouncements />;
  if (path === '/admin/staff-activity') return <AdminStaffActivity />;
  if (path === '/admin/ban-reviews') return <AdminBanReviews />;
  if (path === '/admin/ip-bans') return <AdminIpBans />;
  return <AdminHome user={user} navigate={props.navigate} />;
}

function AdminHome({ user, navigate }) {
  const ownerTools = canAccessOwnerTools(user);
  const roleBadges = [
    { label: 'Staff', enabled: user?.canManageTickets, tone: 'cyan' },
    { label: 'Admin', enabled: user?.canAccessAdmin, tone: 'amber' },
    { label: 'Dev', enabled: user?.canAccessDev, tone: 'emerald' },
    { label: 'Owner / HoD', enabled: ownerTools, tone: 'rose' }
  ].filter((badge) => badge.enabled);

  const priorityActions = [
    user?.canManageTickets && { icon: MessageSquare, title: 'Supportfrågor', text: 'Svar och claim', path: '/admin/tickets/questions', tone: 'blue' },
    user?.canManageTickets && { icon: AlertTriangle, title: 'Spelarrapporter', text: 'Rapporter separat', path: '/admin/tickets/reports', tone: 'amber' },
    user?.canManageTickets && { icon: Search, title: 'Global sökning', text: 'Spelare, bans, ärenden', path: '/admin/search', tone: 'cyan' },
    user?.canAccessAdmin && { icon: Shield, title: 'Ban review', text: 'Granska permabans', path: '/admin/ban-reviews', tone: 'red' },
    user?.canAccessDev && { icon: Activity, title: 'Systemstatus', text: 'Portal, bot, FiveM', path: '/admin/dev-system-status', tone: 'emerald' },
    ownerTools && { icon: Settings, title: 'Portalinställningar', text: 'Sidor och behörighet', path: '/admin/owner-portal-settings', tone: 'rose' }
  ].filter(Boolean).slice(0, 6);

  const sections = [
    {
      title: 'Ärenden & personal',
      description: 'Allt staff använder ofta: support, rapporter, sökning och spelarhistorik.',
      tone: 'cyan',
      items: [
        user?.canManageTickets && { icon: MessageSquare, title: 'Supportfrågor', text: 'Svara på frågor och supportärenden.', path: '/admin/tickets/questions', badge: 'Staff' },
        user?.canManageTickets && { icon: AlertTriangle, title: 'Spelarrapporter', text: 'Hantera rapporter om spelare separat.', path: '/admin/tickets/reports', badge: 'Staff', tone: 'amber' },
        user?.canManageTickets && { icon: Ticket, title: 'Alla staffärenden', text: 'Samlad vy för frågor och spelarrapporter.', path: '/admin/tickets', badge: 'Staff' },
        user?.canManageTickets && { icon: Search, title: 'Global sökning', text: 'Hitta spelare, tickets, bans, strikes och anteckningar snabbt.', path: '/admin/search', badge: 'Staff', tone: 'cyan' },
        user?.canManageTickets && { icon: MessageSquare, title: 'Spelrapporter live', text: 'Rapporter från FiveM direkt till webben.', path: '/admin/reports', badge: 'Staff' },
        user?.canManageTickets && { icon: AlertTriangle, title: 'Varningar & strikes', text: 'Registrera och följ upp åtgärder mot spelare.', path: '/admin/warnings', badge: 'Staff', tone: 'red' },
        user?.canManageTickets && { icon: StickyNote, title: 'Personalanteckningar', text: 'Interna anteckningar för staff och admin.', path: '/admin/staff-notes', badge: 'Staff' },
        user?.canManageTickets && { icon: Shield, title: 'Överklaganden', text: 'Hantera överklaganden från spelare.', path: '/admin/appeals', badge: 'Staff' },
        user?.canManageTickets && { icon: FileText, title: 'Ansökningshistorik', text: 'Sök bland godkända och nekade ansökningar.', path: '/admin/application-history', badge: 'Staff' }
      ]
    },
    {
      title: 'Administration',
      description: 'Beslut, innehåll, loggar och modereringsverktyg för admin och uppåt.',
      tone: 'amber',
      items: [
        user?.canAccessAdmin && { icon: Users, title: 'Ansökningar', text: 'Godkänn eller neka vitlista.', path: '/admin/applications', badge: 'Admin', tone: 'emerald' },
        user?.canAccessAdmin && { icon: FileText, title: 'Stängda ärenden', text: 'Sök i arkivet över stängda staffärenden.', path: '/admin/closed-tickets', badge: 'Admin' },
        user?.canAccessAdmin && { icon: Shield, title: 'Ban review', text: 'Granska permabans och följ upp gamla beslut.', path: '/admin/ban-reviews', badge: 'Admin', tone: 'red' },
        user?.canManageTickets && { icon: BadgeCheck, title: 'Tvåfaktor', text: 'Skydda känsliga åtgärder med Authenticator.', path: '/admin/two-factor', badge: 'Staff' },
        user?.canAccessAdmin && { icon: PenLine, title: 'Innehåll', text: 'Ändra regler, lagbok och kortkommandon.', path: '/admin/content', badge: 'Admin' },
        user?.canAccessAdmin && { icon: Megaphone, title: 'Annonseringar', text: 'Visa nyheter på startsidan.', path: '/admin/announcements', badge: 'Admin', tone: 'cyan' },
        user?.canAccessAdmin && { icon: ClipboardList, title: 'Personallogg', text: 'Se avstängningar, varningar, beslut och personalåtgärder.', path: '/admin/staff-activity', badge: 'Admin' },
        user?.canAccessAdmin && { icon: Shield, title: 'IP-blockeringar', text: 'Blockera IP-adresser från webbportalen.', path: '/admin/ip-bans', badge: 'Admin', tone: 'red' }
      ]
    },
    {
      title: 'Utveckling & drift',
      description: 'Tekniska verktyg för FiveM, Gitea, devflöden, backup och drift.',
      tone: 'emerald',
      items: [
        user?.canAccessDev && { icon: Bug, title: 'Utvecklarärenden', text: 'Buggrapporter syns bara för utvecklare.', path: '/admin/dev-tickets', badge: 'Dev', tone: 'red' },
        user?.canAccessDev && { icon: ClipboardList, title: 'Utvecklaruppgifter', text: 'Dra uppgifter mellan att göra, utveckling, test och klar.', path: '/admin/dev-todo', badge: 'Dev' },
        user?.canAccessDev && { icon: Activity, title: 'Systemstatus', text: 'Portal, bot, databas, FiveM och backup på ett ställe.', path: '/admin/dev-system-status', badge: 'Dev', tone: 'emerald' },
        user?.canAccessDev && { icon: MapPinned, title: 'Livekarta', text: 'Se aktiva spelare på kartan i realtid.', path: '/admin/dev-live-map', badge: 'Dev', tone: 'cyan' },
        user?.canAccessDev && { icon: Server, title: 'Databasbackup', text: 'Skapa, testa och återställ backuper.', path: '/admin/dev-backups', badge: 'Dev' },
        user?.canAccessDev && { icon: GitBranch, title: 'Gitea dashboard', text: 'Repo, PR, issues och Gitea-status.', path: '/admin/dev-gitea', badge: 'Dev' },
        user?.canAccessDev && { icon: Download, title: 'Dev-installer', text: 'Hantera dev-program och nerladdningspaket.', path: '/admin/dev-installer', badge: 'Dev' },
        user?.canAccessFivemConfigs && { icon: Server, title: 'FiveM configs', text: 'Server.cfg som läsbar referens och säker dev-config för godkända dev-program.', path: '/admin/dev-fivem-configs', badge: 'Godkänt devprogram' },
        user?.canAccessDev && { icon: FileText, title: 'Ändringslogg', text: 'Skriv versionsanteckningar och interna uppdateringar.', path: '/admin/dev-changelog', badge: 'Dev' },
        user?.canAccessDev && { icon: PenLine, title: 'Utvecklaranteckningar', text: 'Interna anteckningar endast för utvecklare.', path: '/admin/dev-notes', badge: 'Dev' },
        user?.canAccessDev && { icon: Users, title: 'Aktiva sessioner', text: 'Se inloggningar och logga ut enheter vid behov.', path: '/admin/dev-sessions', badge: 'Dev' },
        user?.canAccessDev && { icon: FileText, title: 'Auditlogg', text: 'Spåra ändringar från staff, admin och dev.', path: '/admin/dev-audit-log', badge: 'Dev' },
        user?.canAccessDev && { icon: Wrench, title: 'Underhållsläge', text: 'Styr driftläge och tydliga meddelanden vid arbete.', path: '/admin/maintenance', badge: 'Dev', tone: 'amber' }
      ]
    },
    {
      title: 'Owner command center',
      description: 'Saker som styr hela portalen, boten, roller och utvecklaråtkomst.',
      tone: 'rose',
      items: [
        ownerTools && { icon: Wrench, title: 'Testcenter', text: 'Skapa testtickets och kontrollera flöden snabbt.', path: '/admin/owner-tests', badge: 'Owner', tone: 'amber' },
        ownerTools && { icon: Bot, title: 'Discord-bot config', text: 'Ändra botens kanaler, automod, tempvoice och alerts.', path: '/admin/owner-discord-bot', badge: 'Owner', tone: 'cyan' },
        ownerTools && { icon: GitBranch, title: 'Gitea-devkonton', text: 'Skapa, spärra och felsök devkonton.', path: '/admin/owner-gitea', badge: 'Owner', tone: 'emerald' },
        ownerTools && { icon: Shield, title: 'Roll & behörigheter', text: 'Ge roller, synka Discord och felsök menyer.', path: '/admin/owner-roles', badge: 'Owner' },
        ownerTools && { icon: BadgeCheck, title: 'Owner-säkerhet', text: 'Aktiva sessioner, utloggning och säkerhetskontroller.', path: '/admin/owner-security', badge: 'Owner', tone: 'red' },
        ownerTools && { icon: Settings, title: 'Portalinställningar', text: 'Ändra texter, säkerhetsbeteende och sidbehörigheter.', path: '/admin/owner-portal-settings', badge: 'Owner' }
      ]
    }
  ].map((section) => ({ ...section, items: section.items.filter(Boolean) })).filter((section) => section.items.length > 0);

  return (
    <div className="space-y-6">
      <div className="v7-admin-hero overflow-hidden rounded-[2rem] border border-cyan-300/15 bg-[radial-gradient(circle_at_top_right,rgba(243,160,135,.16),transparent_24rem),linear-gradient(135deg,rgba(13,30,41,.96),rgba(5,14,24,.98))] p-5 shadow-2xl shadow-black/25 light:border-slate-200 light:bg-white">
        <div className="grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
          <div>
            <p className="v7-kicker text-sm font-black uppercase tracking-[0.35em] text-cyan-300">Administration · V7</p>
            <h1 className="mt-3 text-4xl font-black leading-tight sm:text-5xl">Administrationspanel</h1>
            <p className="mt-3 max-w-3xl text-base font-semibold leading-7 text-slate-400">
              Ett samlat command center för ärenden, moderering, drift, utveckling och owner-verktyg.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {roleBadges.map((badge) => (
                <span
                  key={badge.label}
                  className={`rounded-full border px-3 py-1 text-xs font-black uppercase tracking-widest ${
                    badge.tone === 'rose'
                      ? 'border-rose-300/25 bg-rose-500/10 text-rose-200'
                      : badge.tone === 'emerald'
                      ? 'border-emerald-300/25 bg-emerald-500/10 text-emerald-200'
                      : badge.tone === 'amber'
                      ? 'border-amber-300/25 bg-amber-500/10 text-amber-200'
                      : 'border-cyan-300/25 bg-cyan-500/10 text-cyan-200'
                  }`}
                >
                  {badge.label}
                </span>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              {user?.canManageTickets && (
                <button type="button" className="btn-primary" onClick={() => navigate('/admin/tickets/questions')}>
                  <MessageSquare size={18} /> Öppna supportkö
                </button>
              )}
              <button type="button" className="btn-soft" onClick={() => navigate('/admin/search')}>
                <Search size={18} /> Global sökning
              </button>
              {user?.canAccessDev && (
                <button type="button" className="btn-soft" onClick={() => navigate('/admin/dev-system-status')}>
                  <Activity size={18} /> Systemstatus
                </button>
              )}
            </div>
          </div>

          <div className="v7-quick-panel rounded-3xl border border-white/10 bg-black/15 p-4 light:border-slate-200 light:bg-slate-50">
            <p className="text-xs font-black uppercase tracking-widest text-slate-500">Snabbåtkomst</p>
            <div className="mt-3 grid gap-2">
              {priorityActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.path}
                    type="button"
                    onClick={() => navigate(action.path)}
                    className="v7-quick-action flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-left transition hover:border-cyan-300/30 hover:bg-white/[0.07] light:border-slate-200 light:bg-white"
                  >
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                      action.tone === 'red'
                        ? 'bg-red-500/12 text-red-300'
                        : action.tone === 'amber'
                        ? 'bg-amber-500/12 text-amber-300'
                        : action.tone === 'emerald'
                        ? 'bg-emerald-500/12 text-emerald-300'
                        : action.tone === 'rose'
                        ? 'bg-rose-500/12 text-rose-300'
                        : action.tone === 'cyan'
                        ? 'bg-cyan-500/12 text-cyan-300'
                        : 'bg-blue-500/12 text-blue-300'
                    }`}>
                      <Icon size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-black">{action.title}</span>
                      <span className="block text-xs font-semibold text-slate-500">{action.text}</span>
                    </span>
                    <ChevronRight className="text-slate-500" size={18} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {user?.canManageTickets && <AdminStatsOverview navigate={navigate} />}

      <div className="space-y-5">
        {sections.map((section) => (
          <AdminToolSection key={section.title} {...section} navigate={navigate} />
        ))}
      </div>
    </div>
  );
}

function DevAuditLog() {
  return (
    <AuditLogView
      endpoint="/api/dev/audit-log"
      eyebrow="Utveckling · Säkerhet"
      description="Alla lyckade ändringar från personal-, administrations- och utvecklarpanelerna."
    />
  );
}

function staffActivityLabel(entry) {
  const action = entry.action || '';
  const status = entry.metadata?.status;
  if (action.includes('/staff/bans')) return action.startsWith('DELETE') ? 'Tog bort en avstängning' : 'Stängde av en spelare';
  if (action.includes('/staff/warnings')) return action.startsWith('DELETE') ? 'Tog bort en varning' : (entry.metadata?.kind === 'strike' ? 'Delade ut en varningspoäng' : 'Delade ut en varning');
  if (action.includes('/admin/applications/') && action.includes('/review')) {
    return status === 'accepted' ? 'Godkände en ansökan' : status === 'denied' ? 'Nekade en ansökan' : 'Ändrade en ansökan';
  }
  if (action.includes('/staff/reports/') && action.includes('/claim')) return 'Tog hand om en spelrapport';
  if (action.includes('/staff/reports/') && action.includes('/reply')) return 'Svarade på en spelrapport';
  if (action.includes('/staff/reports/') && action.includes('/status')) return 'Ändrade status på en spelrapport';
  if (action.includes('/tickets/') && action.includes('/messages')) return 'Svarade på ett ärende';
  if (action.includes('/tickets/') && action.includes('/status')) return 'Ändrade status på ett ärende';
  if (action.includes('/staff/appeals/')) return status === 'accepted' ? 'Godkände ett överklagande' : 'Hanterade ett överklagande';
  return 'Utförde en personalåtgärd';
}

function AdminStaffActivity() {
  return (
    <AuditLogView
      endpoint="/api/admin/staff-activity"
      eyebrow="Administration · Personal"
      title="Personallogg"
      description="Se vem som har stängt av, varnat, godkänt ansökningar och hanterat rapporter eller ärenden."
      labelForEntry={staffActivityLabel}
      showTarget
    />
  );
}

function AdminBanReviews() {
  const [data, setData] = useState({ reviews: [], stats: {} });
  const [status, setStatus] = useState('pending');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);

  const load = async (nextStatus = status) => {
    try {
      const result = await api(`/api/admin/ban-reviews?status=${encodeURIComponent(nextStatus)}`);
      setData(result);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(status); }, [status]);

  const decide = async (review, decision) => {
    if (busy) return;
    const label = decision === 'confirm'
      ? 'bekräfta bannen'
      : decision === 'revoke'
        ? 'upphäva bannen'
        : decision === 'convert'
          ? 'markera bannen som tidsban'
          : 'begära mer info';
    const note = String(notes[review.id] || '').trim();
    if (['revoke', 'convert', 'info_requested'].includes(decision) && note.length < 5) {
      setError('Skriv en kort motivering innan du gör beslutet.');
      return;
    }
    setError('');
    setNotice('');
    try {
      const confirmationToken = await confirmSensitiveAction(
        'ban-review-decision',
        review.id,
        `Vill du ${label} för ${review.target_name}? Detta loggas i auditloggen.`
      );
      if (!confirmationToken) return;
      setBusy(`${review.id}:${decision}`);
      const result = await api(`/api/admin/ban-reviews/${review.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, note, confirmationToken })
      });
      setNotice(`Ban review #${review.id} uppdaterades till ${result.review.status}.`);
      setNotes((current) => ({ ...current, [review.id]: '' }));
      await load(status);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const statusOptions = [
    ['pending', `Väntar (${data.stats?.pending || 0})`],
    ['all', 'Alla'],
    ['confirmed', `Bekräftade (${data.stats?.confirmed || 0})`],
    ['revoked', `Upphävda (${data.stats?.revoked || 0})`],
    ['converted', `Tidsban (${data.stats?.converted || 0})`],
    ['info_requested', `Mer info (${data.stats?.infoRequested || 0})`]
  ];

  const statusLabel = {
    pending: 'Väntar granskning',
    confirmed: 'Bekräftad',
    revoked: 'Upphävd',
    converted: 'Tidsban',
    info_requested: 'Mer info begärd'
  };

  const statusClass = {
    pending: 'bg-amber-500/15 text-amber-200',
    confirmed: 'bg-emerald-500/15 text-emerald-200',
    revoked: 'bg-cyan-500/15 text-cyan-200',
    converted: 'bg-purple-500/15 text-purple-200',
    info_requested: 'bg-blue-500/15 text-blue-200'
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-red-300">Administration · Moderering</p>
        <h1 className="mt-2 text-4xl font-black">Ban review queue</h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Alla lyckade Discord-permabans hamnar här för granskning. Upphävning kräver tvåfaktor och gör riktig Discord-unban.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card">
          <p className="text-xs font-black uppercase tracking-widest text-slate-500">Väntar</p>
          <p className="mt-2 text-3xl font-black">{data.stats?.pending || 0}</p>
        </div>
        <div className="card">
          <p className="text-xs font-black uppercase tracking-widest text-slate-500">Redo nu</p>
          <p className="mt-2 text-3xl font-black text-amber-200">{data.stats?.due || 0}</p>
        </div>
        <div className="card">
          <p className="text-xs font-black uppercase tracking-widest text-slate-500">Upphävda</p>
          <p className="mt-2 text-3xl font-black text-cyan-200">{data.stats?.revoked || 0}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {statusOptions.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`rounded-2xl border px-4 py-2 text-sm font-black transition ${status === key ? 'border-cyan-300/40 bg-cyan-500/15 text-cyan-100' : 'border-white/10 bg-white/[0.03] text-slate-400'}`}
            onClick={() => {
              setLoading(true);
              setStatus(key);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}

      {loading ? <LoadingCard /> : (
        <div className="space-y-3">
          {data.reviews.map((review) => {
            const due = new Date(review.review_due_at).getTime() <= Date.now();
            const pending = review.status === 'pending';
            return (
              <div key={review.id} className={`card space-y-4 ${pending && due ? 'border-amber-300/35 bg-amber-500/5' : ''}`}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-black uppercase ${statusClass[review.status] || 'bg-slate-500/15 text-slate-300'}`}>
                        {statusLabel[review.status] || review.status}
                      </span>
                      {pending && due && <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-black uppercase text-amber-100">Redo</span>}
                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-black uppercase text-slate-400">#{review.id}</span>
                    </div>
                    <h2 className="mt-3 break-words text-2xl font-black">{review.target_name}</h2>
                    <p className="mt-1 font-mono text-sm text-slate-400">{review.target_identifier}</p>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{review.reason}</p>
                    <p className="mt-3 text-xs text-slate-500">
                      Bannad av {review.creator_global_name || review.creator_username || review.created_by || 'okänd'} · {formatDate(review.created_at)}
                      {' · '}Granskas {formatDate(review.review_due_at)}
                    </p>
                    {review.reviewed_at && (
                      <p className="mt-1 text-xs text-slate-500">
                        Beslut av {review.reviewer_global_name || review.reviewer_username || review.reviewed_by || 'okänd'} · {formatDate(review.reviewed_at)}
                      </p>
                    )}
                  </div>
                  <ModerationEvidence images={review.evidence} />
                </div>

                {review.decision_note && (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-300">
                    <p className="text-xs font-black uppercase tracking-widest text-slate-500">Beslutsnotering</p>
                    <p className="mt-2 whitespace-pre-wrap">{review.decision_note}</p>
                  </div>
                )}

                {pending && (
                  <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <TextArea
                      label="Notering/motivering"
                      value={notes[review.id] || ''}
                      onChange={(value) => setNotes((current) => ({ ...current, [review.id]: value }))}
                      rows={3}
                    />
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                      <LoadingButton className="btn-primary justify-center" loading={busy === `${review.id}:confirm`} loadingText="Bekräftar..." onClick={() => decide(review, 'confirm')}>
                        Bekräfta ban
                      </LoadingButton>
                      <LoadingButton className="btn-soft justify-center" loading={busy === `${review.id}:info_requested`} loadingText="Sparar..." onClick={() => decide(review, 'info_requested')}>
                        Begär mer info
                      </LoadingButton>
                      <LoadingButton className="btn-soft justify-center" loading={busy === `${review.id}:convert`} loadingText="Sparar..." onClick={() => decide(review, 'convert')}>
                        Markera tidsban
                      </LoadingButton>
                      <LoadingButton className="btn-danger justify-center" loading={busy === `${review.id}:revoke`} loadingText="Upphäver..." onClick={() => decide(review, 'revoke')}>
                        Upphäv ban
                      </LoadingButton>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {!data.reviews.length && <div className="card text-slate-400">Inga ban reviews hittades.</div>}
        </div>
      )}
    </div>
  );
}

function AdminIpBans() {
  const [data, setData] = useState({ bans: [], currentIp: '' });
  const [form, setForm] = useState({ ipAddress: '', reason: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    try {
      setData(await api('/api/admin/ip-bans'));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const create = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    try {
      const ipAddress = form.ipAddress.trim();
      const confirmationToken = await confirmSensitiveAction(
        'ip-ban',
        ipAddress,
        `Blockera IP-adressen ${ipAddress} från hela webbportalen?`
      );
      if (!confirmationToken) return;
      setBusy(true);
      await api('/api/admin/ip-bans', {
        method: 'POST',
        body: JSON.stringify({ ...form, ipAddress, confirmationToken })
      });
      setForm({ ipAddress: '', reason: '' });
      setNotice(`${ipAddress} har blockerats.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (item) => {
    if (busy) return;
    setError('');
    setNotice('');
    try {
      const confirmationToken = await confirmSensitiveAction(
        'revoke-ip-ban',
        item.id,
        `Häv blockeringen för ${item.ip_address}?`
      );
      if (!confirmationToken) return;
      setBusy(true);
      await api(`/api/admin/ip-bans/${item.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ confirmationToken })
      });
      setNotice(`Blockeringen för ${item.ip_address} har hävts.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-red-300">Administration · Säkerhet</p>
        <h1 className="mt-2 text-4xl font-black">IP-blockeringar</h1>
        <p className="mt-2 text-slate-400">Blockerade adresser nekas åtkomst till webbportalen och vanliga API-anrop.</p>
      </div>
      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm text-emerald-200">{notice}</div>}
      <form className="card space-y-4" onSubmit={create}>
        <div>
          <h2 className="text-xl font-black">Blockera IP-adress</h2>
          <p className="mt-1 text-sm text-slate-400">Din nuvarande IP är {data.currentIp || 'okänd'} och kan inte blockeras härifrån.</p>
        </div>
        <Field label="IPv4 eller IPv6" value={form.ipAddress} onChange={(value) => setForm({ ...form, ipAddress: value })} />
        <TextArea label="Anledning (minst 10 tecken)" value={form.reason} onChange={(value) => setForm({ ...form, reason: value })} rows={3} />
        <button className="btn-primary" disabled={busy || !form.ipAddress.trim() || form.reason.trim().length < 10}>
          {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
          {busy ? 'Behandlar...' : 'Blockera IP-adress'}
        </button>
      </form>
      {loading ? <LoadingCard /> : (
        <div className="space-y-3">
          {data.bans.map((item) => {
            const active = !item.revoked_at;
            return (
              <div className={`card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${active ? 'border-red-400/25' : 'opacity-60'}`} key={item.id}>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono font-black">{item.ip_address}</p>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase ${active ? 'bg-red-500/15 text-red-300' : 'bg-slate-500/15 text-slate-400'}`}>
                      {active ? 'Blockerad' : 'Hävd'}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-300">{item.reason}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    Av {item.creator_name || item.creator_username} · {formatDate(item.created_at)}
                    {item.revoked_at ? ` · Hävd ${formatDate(item.revoked_at)} av ${item.revoker_name || item.revoker_username}` : ''}
                  </p>
                </div>
                {active && <button className="btn-soft shrink-0" disabled={busy} onClick={() => revoke(item)}>Häv blockering</button>}
              </div>
            );
          })}
          {!data.bans.length && <div className="card text-slate-400">Inga IP-adresser har blockerats.</div>}
        </div>
      )}
    </div>
  );
}

function AdminTwoFactor({ refresh }) {
  const [status, setStatus] = useState({ enabled: false, recoveryCodesRemaining: 0 });
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => api('/api/admin/two-factor')
    .then(setStatus)
    .catch((err) => setError(err.message))
    .finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const beginSetup = async () => {
    setBusy(true);
    setError('');
    setRecoveryCodes([]);
    try {
      setSetup(await api('/api/admin/two-factor/setup', { method: 'POST', body: '{}' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const enable = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/api/admin/two-factor/enable', {
        method: 'POST',
        body: JSON.stringify({ code })
      });
      setRecoveryCodes(result.recoveryCodes || []);
      setSetup(null);
      setCode('');
      await load();
      await refresh?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const copyRecoveryCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
    } catch {
      setError('Kunde inte kopiera automatiskt. Markera och kopiera koderna manuellt.');
    }
  };

  if (loading) return <LoadingCard />;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Administration · Säkerhet</p>
        <h1 className="mt-2 text-4xl font-black">Tvåfaktorsautentisering</h1>
        <p className="mt-2 text-slate-400">Fungerar med Google Authenticator, Microsoft Authenticator och andra TOTP-appar. Krävs för staff-, admin-, owner- och utvecklarverktyg.</p>
      </div>
      {error && <ErrorBox message={error} />}

      {status.enabled && !recoveryCodes.length && (
        <div className="card border-emerald-400/30 bg-emerald-500/5">
          <BadgeCheck size={40} className="text-emerald-300" />
          <h2 className="mt-4 text-2xl font-black">Tvåfaktor är aktiverad</h2>
          <p className="mt-2 text-slate-400">Authenticator är aktivt. Ditt konto kan nu använda interna staff-, admin-, owner- och utvecklarverktyg.</p>
          <p className="mt-3 text-sm font-bold text-emerald-300">{status.recoveryCodesRemaining} återställningskoder återstår.</p>
        </div>
      )}

      {!status.enabled && !setup && (
        <div className="card">
          <Shield size={40} className="text-blue-300" />
          <h2 className="mt-4 text-2xl font-black">Aktivera tvåfaktor</h2>
          <p className="mt-2 text-slate-400">Efter aktivering kan ditt konto inte göra känsliga åtgärder utan en kod från din telefon.</p>
          <button className="btn-primary mt-5" disabled={busy} onClick={beginSetup}>
            {busy ? 'Skapar säker nyckel...' : 'Starta registrering'}
          </button>
        </div>
      )}

      {setup && (
        <form className="card space-y-5" onSubmit={enable}>
          <div>
            <h2 className="text-2xl font-black">1. Skanna QR-koden</h2>
            <p className="mt-2 text-slate-400">Öppna Google eller Microsoft Authenticator och lägg till ett nytt konto.</p>
          </div>
          <div className="mx-auto w-fit rounded-2xl bg-white p-3">
            <img src={setup.qrCode} alt="QR-kod för tvåfaktorsautentisering" className="h-64 w-64" />
          </div>
          <div className="rounded-2xl bg-white/5 p-4 light:bg-slate-100">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Manuell nyckel</p>
            <p className="mt-2 break-all font-mono text-sm font-black">{setup.secret}</p>
          </div>
          <div>
            <h2 className="text-xl font-black">2. Bekräfta första koden</h2>
            <p className="mt-1 text-sm text-slate-400">Ange den sexsiffriga kod som visas i appen.</p>
          </div>
          <Field label="Authenticator-kod" value={code} onChange={setCode} />
          <button className="btn-primary" disabled={busy || !/^\d{6}$/.test(code.replace(/\s/g, ''))}>
            {busy ? 'Verifierar...' : 'Verifiera och aktivera'}
          </button>
        </form>
      )}

      {recoveryCodes.length > 0 && (
        <div className="card border-amber-400/30 bg-amber-500/5">
          <AlertTriangle size={38} className="text-amber-300" />
          <h2 className="mt-4 text-2xl font-black">Spara återställningskoderna nu</h2>
          <p className="mt-2 text-slate-300">Varje kod kan användas en gång. De visas inte igen efter att du lämnar sidan.</p>
          <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-950 p-4 font-mono text-sm text-white">
            {recoveryCodes.map((recoveryCode) => <span key={recoveryCode}>{recoveryCode}</span>)}
          </div>
          <button className="btn-soft mt-4" onClick={copyRecoveryCodes}>Kopiera koder</button>
        </div>
      )}
    </div>
  );
}

function AuditLogView({
  endpoint,
  eyebrow,
  title = 'Revisionslogg',
  description,
  labelForEntry = (entry) => entry.action,
  showTarget = false
}) {
  const [query, setQuery] = useState('');
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const staffSummary = useMemo(() => {
    if (!showTarget) return [];
    const grouped = new Map();
    for (const entry of logs) {
      const key = entry.actor_discord_id || entry.actor_name;
      const current = grouped.get(key);
      if (current) {
        current.count += 1;
      } else {
        grouped.set(key, {
          name: entry.actor_name,
          discordId: entry.actor_discord_id,
          count: 1,
          latest: entry.created_at
        });
      }
    }
    return [...grouped.values()].sort((a, b) => b.count - a.count);
  }, [logs, showTarget]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      api(`${endpoint}?q=${encodeURIComponent(query)}`)
        .then((data) => setLogs(data.logs || []))
        .catch((err) => {
          setLogs([]);
          setError(err.message);
        })
        .finally(() => setLoading(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [endpoint, query]);
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">{eyebrow}</p>
        <h1 className="mt-2 text-4xl font-black">{title}</h1>
        <p className="mt-2 text-slate-400">{description}</p>
      </div>
      <div className="card">
        <div className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 light:bg-slate-50">
          <Search size={19} className="text-slate-500" />
          <input className="w-full bg-transparent py-4 outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Sök person, åtgärd eller ID..." />
        </div>
      </div>
      {loading && <LoadingCard />}
      {!loading && error && <ErrorBox message={error} />}
      {!loading && showTarget && (
        <div className="card">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-black">Personalöversikt</h2>
              <p className="mt-1 text-sm text-slate-400">Registrerade åtgärder i den hämtade loggen.</p>
            </div>
            <span className="rounded-full bg-blue-500/10 px-3 py-1 text-sm font-black text-blue-300">{staffSummary.length} personal</span>
          </div>
          <div className="divide-y divide-white/10 light:divide-slate-200">
            {staffSummary.map((staff) => (
              <div className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-5" key={staff.discordId || staff.name}>
                <div className="min-w-0">
                  <p className="truncate font-black">{staff.name}</p>
                  <p className="truncate text-xs text-slate-500">{staff.discordId}</p>
                </div>
                <p className="text-sm font-bold text-blue-300">{staff.count} åtgärder</p>
                <p className="text-xs text-slate-500">{formatDate(staff.latest)}</p>
              </div>
            ))}
            {!staffSummary.length && <p className="py-4 text-sm text-slate-400">Ingen personalaktivitet hittades.</p>}
          </div>
        </div>
      )}
      {!loading && (
        <div className="space-y-2">
          {showTarget && <h2 className="pt-2 text-xl font-black">Händelser</h2>}
          {logs.map((entry) => (
            <div className="card py-4" key={entry.id}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-black">{entry.actor_name}</p>
                  <p className="mt-1 text-sm font-bold text-blue-300">{labelForEntry(entry)}</p>
                  {showTarget && entry.target_name && (
                    <p className="mt-1 text-sm text-slate-300">Spelare: {entry.target_name} <span className="text-slate-500">({entry.target_discord_id})</span></p>
                  )}
                  <p className="mt-1 text-xs text-slate-500">{entry.actor_discord_id} · {entry.target_type} {entry.target_id}</p>
                </div>
                <p className="shrink-0 text-xs text-slate-500">{formatDate(entry.created_at)}</p>
              </div>
              {Object.keys(entry.metadata || {}).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(entry.metadata).map(([key, value]) => {
                    const readableValue = value && typeof value === 'object'
                      ? JSON.stringify(value).slice(0, 240)
                      : String(value ?? '').slice(0, 240);
                    return (
                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-slate-400 light:bg-slate-50" key={key}>{key}: {readableValue}</span>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          {!logs.length && <div className="card text-slate-400">Inga loggposter hittades.</div>}
        </div>
      )}
    </div>
  );
}

function DevBackups() {
  const [data, setData] = useState({ backups: [], intervalHours: 0, drillIntervalHours: 0, retention: 0 });
  const [busy, setBusy] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = () => api('/api/dev/backups').then(setData);
  useEffect(() => { load().catch((err) => setError(err.message)); }, []);
  const create = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api('/api/dev/backups', { method: 'POST', body: '{}' });
      setNotice('En ny säker backup har skapats.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const restore = async (item) => {
    setError('');
    const confirmationToken = await confirmSensitiveAction(
      'restore-backup',
      item.id,
      `Återställ databasen från ${formatDate(item.created_at)}?\nEn säkerhetsbackup skapas automatiskt först.`
    );
    if (!confirmationToken) return;
    setBusy(true);
    try {
      await api(`/api/dev/backups/${item.id}/restore`, {
        method: 'POST',
        body: JSON.stringify({ confirmationToken })
      });
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const testRestore = async (item) => {
    setTestingId(item.id);
    setError('');
    setNotice('');
    try {
      const result = await api(`/api/dev/backups/${item.id}/test-restore`, {
        method: 'POST',
        body: '{}'
      });
      setNotice(`Provåterställningen lyckades på ${result.durationMs} ms.`);
      await load();
    } catch (err) {
      setError(err.message);
      await load().catch(() => {});
    } finally {
      setTestingId(null);
    }
  };
  const formatBytes = (bytes) => {
    const value = Number(bytes || 0);
    if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
    return `${(value / 1024 / 1024).toFixed(1)} MB`;
  };
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-emerald-300">Utveckling · Datasäkerhet</p>
        <h1 className="mt-2 text-4xl font-black">Databasbackup</h1>
        <p className="mt-2 text-slate-400">Automatisk backup var {data.intervalHours || 6}:e timme och schemalagd provåterställning var {data.drillIntervalHours || 24}:e timme. De senaste {data.retention || 20} sparas.</p>
      </div>
      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm text-emerald-200">{notice}</div>}
      <div className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black">Skapa backup nu</h2>
          <p className="mt-1 text-sm text-slate-400">Återställning skapar alltid ytterligare en säkerhetsbackup först.</p>
        </div>
        <button className="btn-primary shrink-0" disabled={busy} onClick={create}><Server size={18} /> Skapa backup</button>
      </div>
      <div className="space-y-2">
        {data.backups.map((item) => (
          <div className="card flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-black">{formatDate(item.created_at)}</p>
                <span className="rounded-full bg-blue-500/10 px-2 py-1 text-[10px] font-black uppercase text-blue-300">{item.kind}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{formatBytes(item.size_bytes)} · {item.creator_name || 'System'}</p>
              <p className={`mt-1 text-xs font-bold ${
                item.drill_status === 'passed'
                  ? 'text-emerald-300'
                  : item.drill_status === 'failed'
                    ? 'text-red-300'
                    : 'text-slate-500'
              }`}>
                {item.drill_status === 'passed'
                  ? `Provåterställd ${formatDate(item.drill_checked_at)} · ${item.drill_duration_ms || 0} ms`
                  : item.drill_status === 'failed'
                    ? `Provåterställning misslyckades: ${item.drill_error || 'Okänt fel'}`
                    : 'Väntar på provåterställning'}
              </p>
              {item.restored_at && <p className="mt-1 text-xs text-amber-300">Återställd {formatDate(item.restored_at)} av {item.restorer_name || 'Admin'}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <LoadingButton
                className="btn-soft shrink-0"
                loading={testingId === item.id}
                loadingText="Testar..."
                disabled={busy || testingId !== null || !item.available}
                onClick={() => testRestore(item)}
              >
                Testa
              </LoadingButton>
              <button className="btn-soft shrink-0" disabled={busy || testingId !== null || !item.available} onClick={() => restore(item)}>
                {item.available ? 'Återställ' : 'Fil saknas'}
              </button>
            </div>
          </div>
        ))}
        {!data.backups.length && <div className="card text-slate-400">Ingen backup har skapats ännu.</div>}
      </div>
    </div>
  );
}

function DevSessions() {
  const [data, setData] = useState({ sessions: [], users: 0 });
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = () => api('/api/dev/sessions').then(setData);

  useEffect(() => {
    void load().catch((err) => setError(err.message));
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load().catch(() => {});
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const grouped = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('sv');
    const groups = new Map();
    for (const item of data.sessions || []) {
      const searchable = [
        item.username,
        item.discordId,
        item.ipAddress,
        item.device,
        item.userAgent
      ].join(' ').toLocaleLowerCase('sv');
      if (normalizedQuery && !searchable.includes(normalizedQuery)) continue;
      if (!groups.has(item.userId)) {
        groups.set(item.userId, {
          userId: item.userId,
          username: item.username,
          discordId: item.discordId,
          sessions: []
        });
      }
      groups.get(item.userId).sessions.push(item);
    }
    return [...groups.values()];
  }, [data.sessions, query]);

  const revoke = async (item) => {
    if (!(await requestPortalConfirm({
      title: 'Avsluta session',
      message: `Avsluta sessionen för ${item.username} på ${item.device}?`,
      confirmText: 'Avsluta',
      tone: 'danger'
    }))) return;
    setBusy(item.key);
    setError('');
    setNotice('');
    try {
      await api(`/api/dev/sessions/${item.key}`, { method: 'DELETE' });
      setNotice('Sessionen avslutades.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const revokeAll = async (group) => {
    if (!(await requestPortalConfirm({
      title: 'Logga ut alla enheter',
      message: `Logga ut ${group.username} från alla ${group.sessions.length} enheter?`,
      confirmText: 'Logga ut alla',
      tone: 'danger'
    }))) return;
    setBusy(`user-${group.userId}`);
    setError('');
    setNotice('');
    try {
      const result = await api(`/api/dev/sessions/user/${group.userId}`, { method: 'DELETE' });
      if (result.currentRevoked) {
        window.location.assign('/');
        return;
      }
      setNotice(`${result.revoked} sessioner avslutades för ${group.username}.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Utveckling · Säkerhet</p>
        <h1 className="mt-2 text-4xl font-black">Aktiva sessioner</h1>
        <p className="mt-2 text-slate-400">{data.sessions.length} inloggningar för {data.users} användare. Endast utvecklare och ägare har åtkomst.</p>
      </div>
      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm text-emerald-200">{notice}</div>}
      <div className="card">
        <label className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 light:bg-slate-50">
          <Search className="shrink-0 text-slate-500" size={20} />
          <input
            type="search"
            className="w-full bg-transparent py-4 outline-none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Sök namn, Discord-ID, IP eller enhet..."
          />
          {query && <button type="button" onClick={() => setQuery('')} className="text-slate-500 hover:text-white" aria-label="Rensa sökning"><X size={18} /></button>}
        </label>
      </div>
      <div className="space-y-4">
        {grouped.map((group) => (
          <section className="card" key={group.userId}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-black">{group.username}</h2>
                <p className="mt-1 text-xs text-slate-500">Discord-ID {group.discordId} · {group.sessions.length} sessioner</p>
              </div>
              <LoadingButton
                className="btn-soft shrink-0"
                loading={busy === `user-${group.userId}`}
                loadingText="Loggar ut..."
                disabled={Boolean(busy)}
                onClick={() => revokeAll(group)}
              >
                Logga ut alla
              </LoadingButton>
            </div>
            <div className="mt-4 space-y-2">
              {group.sessions.map((item) => (
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 light:border-slate-200 light:bg-slate-50" key={item.key}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold">{item.device}</p>
                        {item.current && <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-black text-emerald-300">DENNA ENHET</span>}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">IP {item.ipAddress} · Senast aktiv {formatDate(item.lastSeenAt)}</p>
                      <p className="mt-1 text-xs text-slate-600">Inloggad {formatDate(item.createdAt)} · Går ut {formatDate(item.expiresAt)}</p>
                    </div>
                    <LoadingButton
                      className="btn-soft shrink-0"
                      loading={busy === item.key}
                      loadingText="Avslutar..."
                      disabled={Boolean(busy) || item.current}
                      onClick={() => revoke(item)}
                    >
                      {item.current ? 'Aktuell session' : 'Avsluta'}
                    </LoadingButton>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
        {!grouped.length && <div className="card text-slate-400">{query ? 'Inga sessioner matchar sökningen.' : 'Inga aktiva sessioner.'}</div>}
      </div>
    </div>
  );
}

const automodPresetBadWords = [
  'hora',
  'horunge',
  'fitta',
  'kuk',
  'knulla',
  'jävla',
  'idiot',
  'cp',
  'mongo',
  'äckel',
  'cunt',
  'fuck',
  'fucking',
  'bitch',
  'whore',
  'retard',
  'kys',
  'kill yourself'
];

const discordStatusTemplates = [
  ['custom', 'Egen text', 'Visar texten du skriver själv.'],
  ['players', 'Spelare online', 'Visar hur många som är inne på FiveM-servern.'],
  ['staffTickets', 'Öppna stafftickets', 'Visar hur många personalärenden staff har öppna.'],
  ['giteaLastPush', 'Senaste Gitea push', 'Visar senaste push/commit från Gitea.']
];

const defaultDiscordBotConfig = {
  tempvoices: {
    enabled: true,
    categoryId: '',
    lobbyChannelId: '',
    channelNameTemplate: '{user}s kanal',
    userLimit: 0,
    bitrate: 64000,
    autoDeleteEmpty: true,
    allowUserRename: true,
    allowUserLimitEdit: true
  },
  welcome: {
    enabled: true,
    channelId: '',
    dmEnabled: false,
    message: 'Välkommen {user} till Legacy Roleplay! Läs reglerna och skapa en ticket om du behöver hjälp.',
    dmMessage: 'Välkommen till Legacy Roleplay, {user}! Kul att ha dig här.'
  },
  moderation: {
    logChannelId: '',
    reportChannelId: '',
    deleteCommandMessages: true,
    staffDmOnTicket: true
  },
  automod: {
    enabled: false,
    inviteFilter: true,
    linkFilter: false,
    capsFilter: false,
    badWordsFilter: false,
    presetBadWordsFilter: true,
    presetBadWordsCsv: automodPresetBadWords.join('\n'),
    badWordsList: '',
    badWordsMatchMode: 'word',
    badWordsBanFilter: false,
    badWordsBanList: '',
    repeatTextFilter: true,
    repeatTextWindowSeconds: 30,
    repeatTextLimit: 3,
    repeatTextSimilarity: 90,
    mentionLimit: 8,
    emojiLimit: 25,
    lineLimit: 12,
    messageLengthLimit: 1800,
    timeoutMinutes: 10,
    punishment: 'warn',
    ignoredRoleIdsCsv: '',
    ignoredChannelIdsCsv: ''
  },
  status: {
    enabled: true,
    presenceType: 'watching',
    presenceText: 'Legacy Roleplay',
    rotatePresence: false,
    rotationSeconds: 30,
    presenceTemplatesCsv: 'custom'
  },
  alerts: {
    criticalEnabled: true,
    orangeEnabled: true,
    cooldownMinutes: 10
  },
  channels: {
    logChannelId: '',
    welcomeChannelId: '',
    healthAlertChannelId: '',
    statusChannelId: '',
    ticketChannelId: '',
    ticketCategoryId: '',
    transcriptLogChannelId: '',
    portalUpdateChannelId: '',
    portalAnnouncementChannelId: '',
    systemAlertChannelId: '',
    streamAnnouncementChannelId: ''
  },
  roles: {
    staffRoleId: '',
    developerRoleId: '',
    streamerRoleId: '',
    systemAlertDeveloperRoleId: '',
    devInstallerApprovalUserId: '',
    whitelistRoleIdsCsv: '',
    allowedRoleIdsCsv: '',
    protectedRoleIdsCsv: ''
  },
  health: {
    enabled: true,
    portalHealthUrl: 'http://127.0.0.1:3000/api/health',
    checkIntervalSeconds: 60,
    antiRaidWindowSeconds: 60,
    antiRaidJoinLimit: 8,
    antiRaidBanLimit: 5,
    alertOnRecovery: true
  },
  emergencyTickets: {
    enabled: false,
    categoryName: 'LEGACY RESERVTICKETS',
    panelChannelName: 'starta-reservticket',
    transcriptsChannelName: 'reservticket-transcripts',
    panelTitle: 'Ticket System',
    panelDescription: 'Välj en kategori för din ticket:'
  },
  streamer: {
    enabled: true,
    messageTemplate: '{user} streamar nu!'
  },
  commands: {
    moderationEnabled: true,
    clearEnabled: true,
    embedEnabled: true,
    setupEnabled: true,
    ticketsEnabled: true,
    invitesEnabled: true,
    statusEnabled: true,
    discordIdEnabled: true,
    pingEnabled: true
  },
  menus: {
    allowAdministrators: true,
    tempvoiceManagerRoleIdsCsv: '',
    ticketManagerRoleIdsCsv: '',
    setupRoleIdsCsv: '',
    moderationRoleIdsCsv: '',
    embedRoleIdsCsv: ''
  },
  api: {
    rateLimitPerMinute: 120,
    allowRemote: false
  }
};

function mergeDiscordBotConfig(config) {
  return {
    tempvoices: { ...defaultDiscordBotConfig.tempvoices, ...(config?.tempvoices || {}) },
    welcome: { ...defaultDiscordBotConfig.welcome, ...(config?.welcome || {}) },
    moderation: { ...defaultDiscordBotConfig.moderation, ...(config?.moderation || {}) },
    automod: { ...defaultDiscordBotConfig.automod, ...(config?.automod || {}) },
    status: { ...defaultDiscordBotConfig.status, ...(config?.status || {}) },
    alerts: { ...defaultDiscordBotConfig.alerts, ...(config?.alerts || {}) },
    channels: { ...defaultDiscordBotConfig.channels, ...(config?.channels || {}) },
    roles: { ...defaultDiscordBotConfig.roles, ...(config?.roles || {}) },
    health: { ...defaultDiscordBotConfig.health, ...(config?.health || {}) },
    emergencyTickets: { ...defaultDiscordBotConfig.emergencyTickets, ...(config?.emergencyTickets || {}) },
    streamer: { ...defaultDiscordBotConfig.streamer, ...(config?.streamer || {}) },
    commands: { ...defaultDiscordBotConfig.commands, ...(config?.commands || {}) },
    menus: { ...defaultDiscordBotConfig.menus, ...(config?.menus || {}) },
    api: { ...defaultDiscordBotConfig.api, ...(config?.api || {}) }
  };
}

function OwnerDiscordBotPage() {
  const [config, setConfig] = useState(defaultDiscordBotConfig);
  const [meta, setMeta] = useState({ updatedAt: null, updatedBy: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [channelsState, setChannelsState] = useState({ loading: false, channels: [], error: '' });
  const [rolesState, setRolesState] = useState({ loading: false, roles: [], error: '' });
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [permissionForm, setPermissionForm] = useState({
    channelId: '',
    targetType: 'role',
    targetId: '',
    mode: 'allow',
    permissions: ['ViewChannel']
  });

  const load = async () => {
    setLoading(true);
    try {
      const data = await api('/api/owner/discord-bot/config');
      setConfig(mergeDiscordBotConfig(data.config));
      setMeta({ updatedAt: data.updatedAt, updatedBy: data.updatedBy });
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadChannels = async () => {
    setChannelsState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const data = await api('/api/owner/discord-bot/channels');
      setChannelsState({ loading: false, channels: data.channels || [], error: '' });
    } catch (err) {
      setChannelsState({ loading: false, channels: [], error: err.message });
    }
  };

  const loadRoles = async () => {
    setRolesState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const data = await api('/api/owner/discord-bot/roles');
      setRolesState({ loading: false, roles: data.roles || [], error: '' });
    } catch (err) {
      setRolesState({ loading: false, roles: [], error: err.message });
    }
  };

  useEffect(() => {
    void load();
    void loadChannels();
    void loadRoles();
  }, []);

  const setSectionValue = (section, key, value) => {
    setConfig((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [key]: value
      }
    }));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/api/owner/discord-bot/config', {
        method: 'PUT',
        body: JSON.stringify({ config })
      });
      setConfig(mergeDiscordBotConfig(result.config));
      setMeta({ updatedAt: result.updatedAt, updatedBy: 'du' });
      setNotice('Discord-botens config är sparad. Boten kan hämta den via intern endpoint.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const createChannel = async ({ name, type, parentId }) => {
    const result = await api('/api/owner/discord-bot/channels', {
      method: 'POST',
      body: JSON.stringify({ name, type, parentId })
    });
    if (result.channel) {
      setChannelsState((current) => {
        const merged = [result.channel, ...(current.channels || []).filter((channel) => channel.id !== result.channel.id)]
          .sort((a, b) => Number(a.position || 0) - Number(b.position || 0) || String(a.name || '').localeCompare(String(b.name || ''), 'sv'));
        return { loading: false, channels: merged, error: '' };
      });
      setNotice(`Skapade Discord-kanalen ${result.channel.name}.`);
      return result.channel;
    }
    throw new Error('Kanalen skapades inte.');
  };

  const setPermissionFormValue = (key, value) => {
    setPermissionForm((current) => ({ ...current, [key]: value }));
  };

  const togglePermission = (permission) => {
    setPermissionForm((current) => {
      const set = new Set(current.permissions || []);
      if (set.has(permission)) set.delete(permission);
      else set.add(permission);
      return { ...current, permissions: [...set] };
    });
  };

  const applyChannelPermission = async () => {
    setPermissionBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/api/owner/discord-bot/channel-permissions', {
        method: 'POST',
        body: JSON.stringify(permissionForm)
      });
      const target = rolesState.roles.find((role) => String(role.id) === String(permissionForm.targetId));
      const channel = channelsState.channels.find((item) => String(item.id) === String(permissionForm.channelId));
      setNotice(`Behörighet uppdaterad för ${target?.name || permissionForm.targetId} i ${channel?.name || permissionForm.channelId}.`);
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setPermissionBusy(false);
    }
  };

  const test = async (kind) => {
    setTesting(kind);
    setError('');
    setNotice('');
    try {
      const result = await api('/api/owner/discord-bot/test', {
        method: 'POST',
        body: JSON.stringify({ kind })
      });
      setNotice(result.target === 'dm'
        ? 'Test-DM skickat till dig.'
        : `Test skickat till <#${result.channelId}>. Om boten stödjer deleteAfterSeconds tas det bort efter 1 minut.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setTesting('');
    }
  };

  if (loading) return <LoadingCard />;

  const textInputClass = 'input min-w-0 text-sm sm:text-base';
  const textAreaClass = 'input min-h-32 min-w-0 resize-y text-sm leading-6 sm:text-base';
  const configCardClass = 'card min-w-0 overflow-hidden space-y-4 p-4 sm:p-5';
  const configHeaderClass = 'flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between';
  const channelPermissionOptions = [
    ['ViewChannel', 'Visa kanal'],
    ['SendMessages', 'Skicka meddelanden'],
    ['ReadMessageHistory', 'Läsa historik'],
    ['Connect', 'Ansluta voice'],
    ['Speak', 'Prata'],
    ['Stream', 'Streama'],
    ['AttachFiles', 'Bifoga filer'],
    ['EmbedLinks', 'Embeds/länkar'],
    ['MentionEveryone', 'Tagga everyone'],
    ['ManageChannels', 'Hantera kanal'],
    ['MoveMembers', 'Flytta medlemmar']
  ];
  const selectedPresetBadWords = new Set(splitWordList(config.automod.presetBadWordsCsv).map((word) => word.toLowerCase()));
  const togglePresetBadWord = (word) => {
    const current = splitWordList(config.automod.presetBadWordsCsv);
    const normalized = word.toLowerCase();
    const exists = current.some((item) => item.toLowerCase() === normalized);
    const next = exists
      ? current.filter((item) => item.toLowerCase() !== normalized)
      : [...current, word];
    setSectionValue('automod', 'presetBadWordsCsv', wordListToText(next));
  };
  const selectedStatusTemplates = new Set(csvToIds(config.status.presenceTemplatesCsv));
  const toggleStatusTemplate = (key) => {
    const current = csvToIds(config.status.presenceTemplatesCsv);
    const exists = current.includes(key);
    const next = exists ? current.filter((item) => item !== key) : [...current, key];
    setSectionValue('status', 'presenceTemplatesCsv', next.length ? idsToCsv(next) : 'custom');
  };

  return (
    <div className="min-w-0 space-y-5 overflow-hidden">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-bold uppercase tracking-widest text-cyan-300">Owner · Discord</p>
          <h1 className="mt-2 break-words text-3xl font-black leading-tight sm:text-4xl">Discord-bot config</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400 sm:text-base">
            Styr tempvoices, välkomstmeddelanden, loggkanaler, automod, botstatus och kritiska alerts från portalen.
            Bara ägare och Head of Development ser sidan.
          </p>
          {meta.updatedAt && <p className="mt-2 text-xs text-slate-500">Senast sparad {formatDate(meta.updatedAt)}{meta.updatedBy ? ` av ${meta.updatedBy}` : ''}</p>}
        </div>
        <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <LoadingButton className="btn-soft w-full sm:w-auto" loading={testing === 'welcome'} loadingText="Testar..." disabled={Boolean(testing) || saving} onClick={() => test('welcome')}>
            <Bell size={17} /> Testa välkomstkanal
          </LoadingButton>
          <LoadingButton className="btn-soft w-full sm:w-auto" loading={testing === 'dm'} loadingText="Testar..." disabled={Boolean(testing) || saving} onClick={() => test('dm')}>
            <Send size={17} /> Testa DM
          </LoadingButton>
          <LoadingButton className="btn-primary w-full sm:w-auto" loading={saving} loadingText="Sparar..." disabled={Boolean(testing)} onClick={save}>
            <BadgeCheck size={17} /> Spara config
          </LoadingButton>
        </div>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}
      {channelsState.error && <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-sm font-bold text-amber-100">Kunde inte hämta kanalmenyn: {channelsState.error}</div>}
      {rolesState.error && <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-sm font-bold text-amber-100">Kunde inte hämta rollmenyn: {rolesState.error}</div>}

      <div className="grid gap-5 xl:grid-cols-2">
        <section className={configCardClass}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-cyan-300">Voice</p>
              <h2 className="mt-1 text-2xl font-black">Tempvoices</h2>
              <p className="mt-1 text-sm text-slate-400">Stäng av/på systemet och ändra kanalnamn, limits och kategori.</p>
            </div>
            <ConfigToggle checked={config.tempvoices.enabled} onChange={(value) => setSectionValue('tempvoices', 'enabled', value)} label="Aktiv" />
          </div>
          <ConfigField label="Kategori-ID">
            <ChannelPicker
              value={config.tempvoices.categoryId}
              onChange={(value) => setSectionValue('tempvoices', 'categoryId', value)}
              type="category"
              channels={channelsState.channels}
              loading={channelsState.loading}
              onCreate={createChannel}
              placeholder="Discord category ID"
            />
          </ConfigField>
          <ConfigField label="Lobby/skapakanal-ID">
            <ChannelPicker
              value={config.tempvoices.lobbyChannelId}
              onChange={(value) => setSectionValue('tempvoices', 'lobbyChannelId', value)}
              type="voice"
              channels={channelsState.channels}
              loading={channelsState.loading}
              onCreate={createChannel}
              defaultParentId={config.tempvoices.categoryId}
              placeholder="Voice channel ID"
            />
          </ConfigField>
          <ConfigField label="Namnmall">
            <input className={textInputClass} value={config.tempvoices.channelNameTemplate} onChange={(e) => setSectionValue('tempvoices', 'channelNameTemplate', e.target.value)} placeholder="{user}s kanal" />
          </ConfigField>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigField label="User limit">
              <input className={textInputClass} type="number" min="0" max="99" value={config.tempvoices.userLimit} onChange={(e) => setSectionValue('tempvoices', 'userLimit', e.target.value)} />
            </ConfigField>
            <ConfigField label="Bitrate">
              <input className={textInputClass} type="number" min="8000" max="384000" value={config.tempvoices.bitrate} onChange={(e) => setSectionValue('tempvoices', 'bitrate', e.target.value)} />
            </ConfigField>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <ConfigToggle checked={config.tempvoices.autoDeleteEmpty} onChange={(value) => setSectionValue('tempvoices', 'autoDeleteEmpty', value)} label="Ta bort tomma" />
            <ConfigToggle checked={config.tempvoices.allowUserRename} onChange={(value) => setSectionValue('tempvoices', 'allowUserRename', value)} label="Tillåt namnbyte" />
            <ConfigToggle checked={config.tempvoices.allowUserLimitEdit} onChange={(value) => setSectionValue('tempvoices', 'allowUserLimitEdit', value)} label="Tillåt limit" />
          </div>
        </section>

        <section className={configCardClass}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-emerald-300">Välkomstflöde</p>
              <h2 className="mt-1 text-2xl font-black">Välkomstmeddelanden</h2>
              <p className="mt-1 text-sm text-slate-400">Använd <span className="font-mono text-cyan-200">{'{user}'}</span> där namnet ska in.</p>
            </div>
            <ConfigToggle checked={config.welcome.enabled} onChange={(value) => setSectionValue('welcome', 'enabled', value)} label="Aktiv" />
          </div>
          <ConfigField label="Välkomstkanal-ID">
            <ChannelPicker
              value={config.welcome.channelId}
              onChange={(value) => setSectionValue('welcome', 'channelId', value)}
              type="text"
              channels={channelsState.channels}
              loading={channelsState.loading}
              onCreate={createChannel}
              placeholder="Text channel ID"
            />
          </ConfigField>
          <ConfigField label="Meddelande i servern">
            <textarea className={textAreaClass} value={config.welcome.message} onChange={(e) => setSectionValue('welcome', 'message', e.target.value)} />
          </ConfigField>
          <div className="flex items-center justify-between gap-3">
            <ConfigToggle checked={config.welcome.dmEnabled} onChange={(value) => setSectionValue('welcome', 'dmEnabled', value)} label="Skicka DM också" />
          </div>
          <ConfigField label="DM-meddelande">
            <textarea className={textAreaClass} value={config.welcome.dmMessage} onChange={(e) => setSectionValue('welcome', 'dmMessage', e.target.value)} />
          </ConfigField>
        </section>

        <section className={configCardClass}>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-blue-300">Moderering</p>
            <h2 className="mt-1 text-2xl font-black">Loggar & tickets</h2>
            <p className="mt-1 text-sm text-slate-400">Kanaler och beteende för interna botloggar.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigField label="Loggkanal-ID">
              <ChannelPicker value={config.moderation.logChannelId} onChange={(value) => setSectionValue('moderation', 'logChannelId', value)} type="text" channels={channelsState.channels} loading={channelsState.loading} onCreate={createChannel} />
            </ConfigField>
            <ConfigField label="Rapportkanal-ID">
              <ChannelPicker value={config.moderation.reportChannelId} onChange={(value) => setSectionValue('moderation', 'reportChannelId', value)} type="text" channels={channelsState.channels} loading={channelsState.loading} onCreate={createChannel} />
            </ConfigField>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <ConfigToggle checked={config.moderation.deleteCommandMessages} onChange={(value) => setSectionValue('moderation', 'deleteCommandMessages', value)} label="Rensa kommandon" />
            <ConfigToggle checked={config.moderation.staffDmOnTicket} onChange={(value) => setSectionValue('moderation', 'staffDmOnTicket', value)} label="DM vid ticket" />
          </div>
          <LoadingButton className="btn-soft" loading={testing === 'log'} loadingText="Testar..." disabled={Boolean(testing) || saving} onClick={() => test('log')}>
            <MessageSquare size={17} /> Testa loggkanal
          </LoadingButton>
        </section>

        <section className={configCardClass}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-amber-300">Skydd</p>
              <h2 className="mt-1 text-2xl font-black">Automod</h2>
              <p className="mt-1 text-sm text-slate-400">Grundfilter som boten kan använda utan att ändra kod.</p>
            </div>
            <ConfigToggle checked={config.automod.enabled} onChange={(value) => setSectionValue('automod', 'enabled', value)} label="Aktiv" />
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ConfigToggle checked={config.automod.inviteFilter} onChange={(value) => setSectionValue('automod', 'inviteFilter', value)} label="Blocka invites" />
            <ConfigToggle checked={config.automod.linkFilter} onChange={(value) => setSectionValue('automod', 'linkFilter', value)} label="Blocka länkar" />
            <ConfigToggle checked={config.automod.capsFilter} onChange={(value) => setSectionValue('automod', 'capsFilter', value)} label="Caps-filter" />
            <ConfigToggle checked={config.automod.badWordsFilter} onChange={(value) => setSectionValue('automod', 'badWordsFilter', value)} label="Bad words" />
            <ConfigToggle checked={config.automod.presetBadWordsFilter} onChange={(value) => setSectionValue('automod', 'presetBadWordsFilter', value)} label="Förvalda bad words" />
            <ConfigToggle checked={config.automod.badWordsBanFilter} onChange={(value) => setSectionValue('automod', 'badWordsBanFilter', value)} label="Ban-ord" />
            <ConfigToggle checked={config.automod.repeatTextFilter} onChange={(value) => setSectionValue('automod', 'repeatTextFilter', value)} label="Repetitiv text" />
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Förvalda ord</p>
                <p className="mt-1 text-xs text-slate-500">Välj vilka av standardorden boten ska använda. Egna ord skriver du i listan under.</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn-soft px-3 py-2 text-xs" onClick={() => setSectionValue('automod', 'presetBadWordsCsv', wordListToText(automodPresetBadWords))}>
                  Välj alla
                </button>
                <button type="button" className="btn-soft px-3 py-2 text-xs" onClick={() => setSectionValue('automod', 'presetBadWordsCsv', '')}>
                  Rensa
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {automodPresetBadWords.map((word) => {
                const selected = selectedPresetBadWords.has(word.toLowerCase());
                return (
                  <button
                    key={word}
                    type="button"
                    className={`rounded-full border px-3 py-1 text-xs font-black transition ${
                      selected
                        ? 'border-emerald-300/40 bg-emerald-500/15 text-emerald-100'
                        : 'border-white/10 bg-white/[0.03] text-slate-500'
                    }`}
                    onClick={() => togglePresetBadWord(word)}
                  >
                    {selected ? '✓ ' : ''}{word}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <ConfigField label="Max mentions">
              <input className={textInputClass} type="number" min="0" max="50" value={config.automod.mentionLimit} onChange={(e) => setSectionValue('automod', 'mentionLimit', e.target.value)} />
            </ConfigField>
            <ConfigField label="Max emojis">
              <input className={textInputClass} type="number" min="0" max="100" value={config.automod.emojiLimit} onChange={(e) => setSectionValue('automod', 'emojiLimit', e.target.value)} />
            </ConfigField>
            <ConfigField label="Max rader">
              <input className={textInputClass} type="number" min="0" max="100" value={config.automod.lineLimit} onChange={(e) => setSectionValue('automod', 'lineLimit', e.target.value)} />
            </ConfigField>
            <ConfigField label="Max tecken">
              <input className={textInputClass} type="number" min="0" max="4000" value={config.automod.messageLengthLimit} onChange={(e) => setSectionValue('automod', 'messageLengthLimit', e.target.value)} />
            </ConfigField>
            <ConfigField label="Timeout minuter">
              <input className={textInputClass} type="number" min="1" max="1440" value={config.automod.timeoutMinutes} onChange={(e) => setSectionValue('automod', 'timeoutMinutes', e.target.value)} />
            </ConfigField>
            <ConfigField label="Åtgärd">
              <select className={textInputClass} value={config.automod.punishment} onChange={(e) => setSectionValue('automod', 'punishment', e.target.value)}>
                <option value="none">Ingen</option>
                <option value="delete">Ta bort meddelande</option>
                <option value="warn">Varna</option>
                <option value="timeout">Timeout</option>
              </select>
            </ConfigField>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <ConfigField label="Repeat-fönster sek">
              <input className={textInputClass} type="number" min="5" max="300" value={config.automod.repeatTextWindowSeconds} onChange={(e) => setSectionValue('automod', 'repeatTextWindowSeconds', e.target.value)} />
            </ConfigField>
            <ConfigField label="Repeat-limit">
              <input className={textInputClass} type="number" min="2" max="20" value={config.automod.repeatTextLimit} onChange={(e) => setSectionValue('automod', 'repeatTextLimit', e.target.value)} />
            </ConfigField>
            <ConfigField label="Likhet %">
              <input className={textInputClass} type="number" min="60" max="100" value={config.automod.repeatTextSimilarity} onChange={(e) => setSectionValue('automod', 'repeatTextSimilarity', e.target.value)} />
            </ConfigField>
          </div>
          <div className="grid gap-3 lg:grid-cols-[1.3fr_0.7fr]">
            <ConfigField label="Bad words-lista">
              <textarea
                className={textAreaClass}
                value={config.automod.badWordsList}
                onChange={(e) => setSectionValue('automod', 'badWordsList', e.target.value)}
                placeholder="Ett ord per rad, eller separera med kommatecken"
              />
            </ConfigField>
            <ConfigField label="Bad words-matchning">
              <select className={textInputClass} value={config.automod.badWordsMatchMode} onChange={(e) => setSectionValue('automod', 'badWordsMatchMode', e.target.value)}>
                <option value="word">Hela ord</option>
                <option value="contains">Innehåller text</option>
              </select>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                “Hela ord” ger färre felträffar. “Innehåller text” är hårdare men kan träffa fel.
              </p>
            </ConfigField>
          </div>
          <ConfigField label="Ban-ord-lista">
            <textarea
              className={textAreaClass}
              value={config.automod.badWordsBanList}
              onChange={(e) => setSectionValue('automod', 'badWordsBanList', e.target.value)}
              placeholder="Ord/fraser som ska ge ban direkt. Ett per rad."
            />
            <p className="mt-2 text-xs leading-5 text-rose-200/80">
              Använd sparsamt. Ban-ord tar bort meddelandet och försöker banna användaren direkt om boten har rätt behörighet.
            </p>
          </ConfigField>
          <div className="grid gap-3 md:grid-cols-2">
            <ConfigField label="Ignorera roller">
              <RoleIdsPicker
                value={config.automod.ignoredRoleIdsCsv}
                onChange={(value) => setSectionValue('automod', 'ignoredRoleIdsCsv', value)}
                roles={rolesState.roles}
                loading={rolesState.loading}
                help="Roller som automod aldrig ska ta."
              />
            </ConfigField>
            <ConfigField label="Ignorera kanaler/kategorier">
              <ChannelIdsPicker
                value={config.automod.ignoredChannelIdsCsv}
                onChange={(value) => setSectionValue('automod', 'ignoredChannelIdsCsv', value)}
                channels={channelsState.channels}
                loading={channelsState.loading}
                help="Välj textkanaler, voicekanaler eller kategorier som ska bypassa automod."
              />
            </ConfigField>
          </div>
        </section>

        <section className={configCardClass}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-purple-300">Drift</p>
              <h2 className="mt-1 text-2xl font-black">Botstatus</h2>
              <p className="mt-1 text-sm text-slate-400">Presence/status som visas på Discord.</p>
            </div>
            <ConfigToggle checked={config.status.enabled} onChange={(value) => setSectionValue('status', 'enabled', value)} label="Aktiv" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigField label="Typ">
              <select className={textInputClass} value={config.status.presenceType} onChange={(e) => setSectionValue('status', 'presenceType', e.target.value)}>
                <option value="watching">Tittar på</option>
                <option value="playing">Spelar</option>
                <option value="listening">Lyssnar på</option>
                <option value="competing">Tävlar i</option>
              </select>
            </ConfigField>
            <ConfigField label="Text">
              <input className={textInputClass} value={config.status.presenceText} onChange={(e) => setSectionValue('status', 'presenceText', e.target.value)} />
            </ConfigField>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Välj statusar</p>
            <p className="mt-1 text-xs text-slate-500">Om rotation är av visas första valda statusen. Om rotation är på växlar boten mellan valda statusar.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {discordStatusTemplates.map(([key, label, help]) => (
                <button
                  key={key}
                  type="button"
                  className={`rounded-2xl border p-3 text-left transition ${
                    selectedStatusTemplates.has(key)
                      ? 'border-purple-300/40 bg-purple-500/15 text-purple-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-400'
                  }`}
                  onClick={() => toggleStatusTemplate(key)}
                >
                  <span className="block text-sm font-black">{selectedStatusTemplates.has(key) ? '✓ ' : ''}{label}</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">{help}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigToggle checked={config.status.rotatePresence} onChange={(value) => setSectionValue('status', 'rotatePresence', value)} label="Rotera status automatiskt" />
            <ConfigField label="Byt var sekund">
              <input className={textInputClass} type="number" min="15" max="300" value={config.status.rotationSeconds} onChange={(e) => setSectionValue('status', 'rotationSeconds', e.target.value)} />
            </ConfigField>
          </div>
          <div className="rounded-2xl border border-cyan-300/15 bg-cyan-500/5 p-3 text-xs leading-5 text-cyan-100/80">
            Variabler i egen text: <span className="font-mono">{'{players}'}</span>, <span className="font-mono">{'{maxPlayers}'}</span>, <span className="font-mono">{'{staffTickets}'}</span>, <span className="font-mono">{'{giteaLastPush}'}</span>.
          </div>
        </section>

        <section className={configCardClass}>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-red-300">Alerts</p>
            <h2 className="mt-1 text-2xl font-black">Kritiska händelser</h2>
            <p className="mt-1 text-sm text-slate-400">Styr om boten ska skicka orange/kritiska alerts och cooldown.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <ConfigToggle checked={config.alerts.criticalEnabled} onChange={(value) => setSectionValue('alerts', 'criticalEnabled', value)} label="Kritiska alerts" />
            <ConfigToggle checked={config.alerts.orangeEnabled} onChange={(value) => setSectionValue('alerts', 'orangeEnabled', value)} label="Orange alerts" />
          </div>
          <ConfigField label="Cooldown minuter">
            <input className={textInputClass} type="number" min="1" max="1440" value={config.alerts.cooldownMinutes} onChange={(e) => setSectionValue('alerts', 'cooldownMinutes', e.target.value)} />
          </ConfigField>
        </section>

        <section className={`${configCardClass} xl:col-span-2`}>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-cyan-300">Discord-ID:n</p>
            <h2 className="mt-1 text-2xl font-black">Kanaler</h2>
            <p className="mt-1 text-sm text-slate-400">Alla kanal-ID:n boten använder. Tomt fält betyder fallback från .env eller befintlig setup.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[
              ['Loggkanal', 'logChannelId', 'text'],
              ['Välkomstkanal', 'welcomeChannelId', 'text'],
              ['Health/alert-kanal', 'healthAlertChannelId', 'text'],
              ['Statuskanal', 'statusChannelId', 'text'],
              ['Reservticket panel', 'ticketChannelId', 'text'],
              ['Reservticket kategori', 'ticketCategoryId', 'category'],
              ['Transcript-logg', 'transcriptLogChannelId', 'text'],
              ['Portal updates', 'portalUpdateChannelId', 'text'],
              ['Portal annonseringar', 'portalAnnouncementChannelId', 'text'],
              ['Systemalerts', 'systemAlertChannelId', 'text'],
              ['Stream alerts', 'streamAnnouncementChannelId', 'text']
            ].map(([label, key, type]) => (
              <ConfigField key={key} label={label}>
                <ChannelPicker
                  value={config.channels[key]}
                  onChange={(value) => setSectionValue('channels', key, value)}
                  type={type}
                  channels={channelsState.channels}
                  loading={channelsState.loading}
                  onCreate={createChannel}
                  defaultParentId={config.channels.ticketCategoryId}
                  placeholder="Discord channel ID"
                />
              </ConfigField>
            ))}
          </div>
        </section>

        <section className={`${configCardClass} xl:col-span-2`}>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-rose-300">Discord-behörigheter</p>
            <h2 className="mt-1 text-2xl font-black">Kanalbehörigheter</h2>
            <p className="mt-1 text-sm text-slate-400">Välj kanal, roll/användare och om behörigheter ska tillåtas, nekas eller rensas. Ändringen görs direkt i Discord.</p>
          </div>
          <div className="grid gap-3 lg:grid-cols-4">
            <ConfigField label="Kanal">
              <ChannelPicker
                value={permissionForm.channelId}
                onChange={(value) => setPermissionFormValue('channelId', value)}
                type="any"
                channels={channelsState.channels}
                loading={channelsState.loading}
                onCreate={createChannel}
                placeholder="Discord channel ID"
              />
            </ConfigField>
            <ConfigField label="Mål">
              <select
                className={textInputClass}
                value={permissionForm.targetType}
                onChange={(e) => {
                  setPermissionForm((current) => ({ ...current, targetType: e.target.value, targetId: '' }));
                }}
              >
                <option value="role">Roll</option>
                <option value="user">Användare</option>
              </select>
            </ConfigField>
            <ConfigField label={permissionForm.targetType === 'user' ? 'Användar-ID' : 'Roll'}>
              {permissionForm.targetType === 'user' ? (
                <input
                  className={textInputClass}
                  value={permissionForm.targetId}
                  onChange={(e) => setPermissionFormValue('targetId', e.target.value)}
                  placeholder="Discord user ID"
                />
              ) : (
                <RolePicker
                  value={permissionForm.targetId}
                  onChange={(value) => setPermissionFormValue('targetId', value)}
                  roles={rolesState.roles}
                  loading={rolesState.loading}
                />
              )}
            </ConfigField>
            <ConfigField label="Åtgärd">
              <select className={textInputClass} value={permissionForm.mode} onChange={(e) => setPermissionFormValue('mode', e.target.value)}>
                <option value="allow">Tillåt</option>
                <option value="deny">Neka</option>
                <option value="clear">Rensa override</option>
              </select>
            </ConfigField>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {channelPermissionOptions.map(([key, label]) => (
              <ConfigToggle
                key={key}
                checked={(permissionForm.permissions || []).includes(key)}
                onChange={() => togglePermission(key)}
                label={label}
              />
            ))}
          </div>
          <LoadingButton
            className="btn-primary w-full justify-center sm:w-auto"
            loading={permissionBusy}
            loadingText="Sparar behörighet..."
            disabled={!permissionForm.channelId || !permissionForm.targetId || !(permissionForm.permissions || []).length}
            onClick={applyChannelPermission}
          >
            <Shield size={17} /> Spara kanalbehörighet
          </LoadingButton>
        </section>

        <section className={`${configCardClass} xl:col-span-2`}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-violet-300">Botmenyer</p>
              <h2 className="mt-1 text-2xl font-black">Behörigheter för Discord-menyer</h2>
              <p className="mt-1 text-sm text-slate-400">Styr vilka roller som får använda känsliga botmenyer och kommandogrupper. Admins kan tillåtas automatiskt.</p>
            </div>
            <ConfigToggle checked={config.menus.allowAdministrators} onChange={(value) => setSectionValue('menus', 'allowAdministrators', value)} label="Admins alltid OK" />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {[
              ['Tempvoice manager', 'tempvoiceManagerRoleIdsCsv', 'Kan styra alla TempVoice-paneler.'],
              ['Reservtickets', 'ticketManagerRoleIdsCsv', 'Kan starta/stoppa och claima Discord-reservtickets.'],
              ['Setup-kommandon', 'setupRoleIdsCsv', 'Kan köra /setup och /tempvoice_setup.'],
              ['Moderering', 'moderationRoleIdsCsv', 'Kan använda moderation/clear-kommandon.'],
              ['Embed-utskick', 'embedRoleIdsCsv', 'Kan skicka embeds via boten.']
            ].map(([label, key, help]) => (
              <ConfigField key={key} label={label}>
                <RoleIdsPicker
                  value={config.menus[key]}
                  onChange={(value) => setSectionValue('menus', key, value)}
                  roles={rolesState.roles}
                  loading={rolesState.loading}
                  help={help}
                />
              </ConfigField>
            ))}
          </div>
        </section>

        <section className={`${configCardClass} xl:col-span-2`}>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-indigo-300">Behörighet</p>
            <h2 className="mt-1 text-2xl font-black">Roller och godkännare</h2>
            <p className="mt-1 text-sm text-slate-400">Kommaseparera flera roll-ID:n där fältet säger CSV.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[
              ['Staff-roll', 'staffRoleId'],
              ['Developer-roll', 'developerRoleId'],
              ['Streamer-roll', 'streamerRoleId'],
              ['Orange alert-roll', 'systemAlertDeveloperRoleId'],
              ['Dev-installer godkännare', 'devInstallerApprovalUserId'],
              ['Whitelistroller CSV', 'whitelistRoleIdsCsv'],
              ['Tillåtna command-roller CSV', 'allowedRoleIdsCsv'],
              ['Skyddade moderation-roller CSV', 'protectedRoleIdsCsv']
            ].map(([label, key]) => (
              <ConfigField key={key} label={label}>
                <input className={textInputClass} value={config.roles[key]} onChange={(e) => setSectionValue('roles', key, e.target.value)} placeholder={key.endsWith('Csv') ? '123,456,789' : 'Discord role/user ID'} />
              </ConfigField>
            ))}
          </div>
        </section>

        <section className={configCardClass}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-emerald-300">Drift</p>
              <h2 className="mt-1 text-2xl font-black">Health & anti-raid</h2>
              <p className="mt-1 text-sm text-slate-400">Kontroll av portal/FiveM/databas och raid-detektering.</p>
            </div>
            <ConfigToggle checked={config.health.enabled} onChange={(value) => setSectionValue('health', 'enabled', value)} label="Aktiv" />
          </div>
          <ConfigField label="Health URL">
            <input className={textInputClass} value={config.health.portalHealthUrl} onChange={(e) => setSectionValue('health', 'portalHealthUrl', e.target.value)} />
          </ConfigField>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigField label="Check intervall sek">
              <input className={textInputClass} type="number" min="15" max="3600" value={config.health.checkIntervalSeconds} onChange={(e) => setSectionValue('health', 'checkIntervalSeconds', e.target.value)} />
            </ConfigField>
            <ConfigField label="Raid-fönster sek">
              <input className={textInputClass} type="number" min="10" max="3600" value={config.health.antiRaidWindowSeconds} onChange={(e) => setSectionValue('health', 'antiRaidWindowSeconds', e.target.value)} />
            </ConfigField>
            <ConfigField label="Join-limit">
              <input className={textInputClass} type="number" min="2" max="200" value={config.health.antiRaidJoinLimit} onChange={(e) => setSectionValue('health', 'antiRaidJoinLimit', e.target.value)} />
            </ConfigField>
            <ConfigField label="Ban-limit">
              <input className={textInputClass} type="number" min="2" max="200" value={config.health.antiRaidBanLimit} onChange={(e) => setSectionValue('health', 'antiRaidBanLimit', e.target.value)} />
            </ConfigField>
          </div>
          <ConfigToggle checked={config.health.alertOnRecovery} onChange={(value) => setSectionValue('health', 'alertOnRecovery', value)} label="Meddela när allt är online igen" />
        </section>

        <section className={configCardClass}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-orange-300">Fallback</p>
              <h2 className="mt-1 text-2xl font-black">Reservtickets</h2>
              <p className="mt-1 text-sm text-slate-400">Discord-ticketläge när hemsidan ligger nere.</p>
            </div>
            <ConfigToggle checked={config.emergencyTickets.enabled} onChange={(value) => setSectionValue('emergencyTickets', 'enabled', value)} label="Aktiv" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigField label="Kategori-namn">
              <input className={textInputClass} value={config.emergencyTickets.categoryName} onChange={(e) => setSectionValue('emergencyTickets', 'categoryName', e.target.value)} />
            </ConfigField>
            <ConfigField label="Panelkanal-namn">
              <input className={textInputClass} value={config.emergencyTickets.panelChannelName} onChange={(e) => setSectionValue('emergencyTickets', 'panelChannelName', e.target.value)} />
            </ConfigField>
            <ConfigField label="Transcriptkanal-namn">
              <input className={textInputClass} value={config.emergencyTickets.transcriptsChannelName} onChange={(e) => setSectionValue('emergencyTickets', 'transcriptsChannelName', e.target.value)} />
            </ConfigField>
            <ConfigField label="Panelrubrik">
              <input className={textInputClass} value={config.emergencyTickets.panelTitle} onChange={(e) => setSectionValue('emergencyTickets', 'panelTitle', e.target.value)} />
            </ConfigField>
          </div>
          <ConfigField label="Paneltext">
            <textarea className={textAreaClass} value={config.emergencyTickets.panelDescription} onChange={(e) => setSectionValue('emergencyTickets', 'panelDescription', e.target.value)} />
          </ConfigField>
        </section>

        <section className={configCardClass}>
          <div className={configHeaderClass}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-fuchsia-300">Community</p>
              <h2 className="mt-1 text-2xl font-black">Stream alerts</h2>
              <p className="mt-1 text-sm text-slate-400">Annonsera när personer med streamer-roll går live.</p>
            </div>
            <ConfigToggle checked={config.streamer.enabled} onChange={(value) => setSectionValue('streamer', 'enabled', value)} label="Aktiv" />
          </div>
          <ConfigField label="Meddelandemall">
            <input className={textInputClass} value={config.streamer.messageTemplate} onChange={(e) => setSectionValue('streamer', 'messageTemplate', e.target.value)} placeholder="{user} streamar nu!" />
          </ConfigField>
        </section>

        <section className={configCardClass}>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-slate-300">Kontroll</p>
            <h2 className="mt-1 text-2xl font-black">Slash commands & API</h2>
            <p className="mt-1 text-sm text-slate-400">Stäng av kommandogrupper utan att ta ner boten.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              ['Moderering', 'moderationEnabled'],
              ['Clear', 'clearEnabled'],
              ['Embed', 'embedEnabled'],
              ['Setup', 'setupEnabled'],
              ['Reservtickets', 'ticketsEnabled'],
              ['Invites', 'invitesEnabled'],
              ['Status', 'statusEnabled'],
              ['Discord-ID', 'discordIdEnabled'],
              ['Ping', 'pingEnabled']
            ].map(([label, key]) => (
              <ConfigToggle key={key} checked={config.commands[key]} onChange={(value) => setSectionValue('commands', key, value)} label={label} />
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigField label="Bot-API limit/minut">
              <input className={textInputClass} type="number" min="20" max="2000" value={config.api.rateLimitPerMinute} onChange={(e) => setSectionValue('api', 'rateLimitPerMinute', e.target.value)} />
            </ConfigField>
            <ConfigToggle checked={config.api.allowRemote} onChange={(value) => setSectionValue('api', 'allowRemote', value)} label="Tillåt remote API" />
          </div>
        </section>
      </div>
    </div>
  );
}

function ChannelPicker({ value, onChange, type = 'text', channels = [], loading = false, onCreate, defaultParentId = '', placeholder = 'Discord channel ID' }) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState(defaultParentId || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!showCreate) setParentId(defaultParentId || '');
  }, [defaultParentId, showCreate]);

  const categories = useMemo(
    () => channels.filter((channel) => channel.type === 'category'),
    [channels]
  );
  const categoryById = useMemo(
    () => new Map(categories.map((channel) => [channel.id, channel])),
    [categories]
  );
  const filteredChannels = useMemo(() => {
    const allowed = type === 'any'
      ? ['text', 'announcement', 'voice', 'category']
      : type === 'category'
      ? ['category']
      : type === 'voice'
        ? ['voice']
        : ['text', 'announcement'];
    return channels.filter((channel) => allowed.includes(channel.type));
  }, [channels, type]);
  const selectedExists = !value || filteredChannels.some((channel) => String(channel.id) === String(value));
  const createType = type === 'category' ? 'category' : type === 'voice' ? 'voice' : 'text';
  const icon = (channel) => {
    if (channel.type === 'category') return '📁';
    if (channel.type === 'voice') return '🔊';
    if (channel.type === 'announcement') return '📣';
    return '#';
  };
  const optionLabel = (channel) => {
    const parent = channel.parentId ? categoryById.get(channel.parentId)?.name : '';
    return `${icon(channel)} ${channel.name}${parent ? ` · ${parent}` : ''}`;
  };

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const channel = await onCreate({ name, type: createType, parentId: createType === 'category' ? '' : parentId });
      onChange(channel.id);
      setName('');
      setShowCreate(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-w-0 space-y-2">
      <select
        className="input min-w-0 text-sm sm:text-base"
        value={selectedExists ? (value || '') : '__manual__'}
        onChange={(event) => {
          const next = event.target.value;
          if (next === '__manual__') return;
          onChange(next);
        }}
        disabled={loading}
      >
        <option value="">{loading ? 'Hämtar kanaler...' : 'Välj kanal...'}</option>
        {!selectedExists && <option value="__manual__">Nuvarande ID: {value}</option>}
        {filteredChannels.map((channel) => (
          <option key={channel.id} value={channel.id}>{optionLabel(channel)}</option>
        ))}
      </select>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input
          className="input min-w-0 text-sm sm:text-base"
          value={value || ''}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
        <button type="button" className="btn-soft w-full whitespace-nowrap sm:w-auto" onClick={() => setShowCreate((current) => !current)}>
          {showCreate ? 'Stäng' : 'Skapa'}
        </button>
      </div>

      {showCreate && (
        <div className="space-y-3 rounded-2xl border border-cyan-300/15 bg-cyan-500/5 p-3">
          <input
            className="input min-w-0 text-sm sm:text-base"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={createType === 'category' ? 'Namn på kategori' : createType === 'voice' ? 'Namn på voicekanal' : 'Namn på textkanal'}
          />
          {createType !== 'category' && (
            <select className="input min-w-0 text-sm sm:text-base" value={parentId} onChange={(event) => setParentId(event.target.value)}>
              <option value="">Ingen kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>📁 {category.name}</option>
              ))}
            </select>
          )}
          {error && <p className="text-xs font-bold text-red-300">{error}</p>}
          <LoadingButton className="btn-primary w-full" loading={busy} loadingText="Skapar..." disabled={!name.trim() || busy} onClick={create}>
            Skapa och välj
          </LoadingButton>
        </div>
      )}
    </div>
  );
}

function csvToIds(value) {
  return [...new Set(String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean))];
}

function idsToCsv(ids) {
  return [...new Set((ids || []).map((item) => String(item || '').trim()).filter(Boolean))].join(',');
}

function splitWordList(value) {
  return [...new Set(String(value || '')
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean))];
}

function wordListToText(words) {
  return [...new Set((words || []).map((item) => String(item || '').trim()).filter(Boolean))].join('\n');
}

function RolePicker({ value, onChange, roles = [], loading = false }) {
  const selectedExists = !value || roles.some((role) => String(role.id) === String(value));

  return (
    <div className="min-w-0 space-y-2">
      <select
        className="input min-w-0 text-sm sm:text-base"
        value={selectedExists ? (value || '') : '__manual__'}
        onChange={(event) => {
          const next = event.target.value;
          if (next === '__manual__') return;
          onChange(next);
        }}
        disabled={loading}
      >
        <option value="">{loading ? 'Hämtar roller...' : 'Välj roll...'}</option>
        {!selectedExists && <option value="__manual__">Nuvarande ID: {value}</option>}
        {roles.map((role) => (
          <option key={role.id} value={role.id}>
            {role.everyone ? '@everyone' : role.name}
          </option>
        ))}
      </select>
      <input
        className="input min-w-0 text-sm sm:text-base"
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Discord role ID"
      />
    </div>
  );
}

function RoleIdsPicker({ value, onChange, roles = [], loading = false, help = '' }) {
  const ids = csvToIds(value);
  const addRole = (roleId) => {
    if (!roleId) return;
    onChange(idsToCsv([...ids, roleId]));
  };
  const removeRole = (roleId) => onChange(idsToCsv(ids.filter((id) => id !== roleId)));
  const roleName = (roleId) => roles.find((role) => String(role.id) === String(roleId))?.name || roleId;

  return (
    <div className="min-w-0 space-y-2">
      <select
        className="input min-w-0 text-sm sm:text-base"
        value=""
        onChange={(event) => addRole(event.target.value)}
        disabled={loading}
      >
        <option value="">{loading ? 'Hämtar roller...' : 'Lägg till roll...'}</option>
        {roles
          .filter((role) => !ids.includes(String(role.id)))
          .map((role) => (
            <option key={role.id} value={role.id}>
              {role.everyone ? '@everyone' : role.name}
            </option>
          ))}
      </select>
      {ids.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {ids.map((roleId) => (
            <button
              key={roleId}
              type="button"
              className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-black text-slate-200 transition hover:border-rose-300/40 hover:text-rose-100"
              onClick={() => removeRole(roleId)}
            >
              {roleName(roleId)} ×
            </button>
          ))}
        </div>
      )}
      <input
        className="input min-w-0 text-sm sm:text-base"
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        placeholder="123,456,789"
      />
      {help && <p className="text-xs leading-5 text-slate-500">{help}</p>}
    </div>
  );
}

function ChannelIdsPicker({ value, onChange, channels = [], loading = false, help = '' }) {
  const ids = csvToIds(value);
  const addChannel = (channelId) => {
    if (!channelId) return;
    onChange(idsToCsv([...ids, channelId]));
  };
  const removeChannel = (channelId) => onChange(idsToCsv(ids.filter((id) => id !== channelId)));
  const channelLabel = (channelId) => {
    const channel = channels.find((item) => String(item.id) === String(channelId));
    if (!channel) return channelId;
    if (channel.type === 'category') return `📁 ${channel.name}`;
    if (channel.type === 'voice') return `🔊 ${channel.name}`;
    if (channel.type === 'announcement') return `📣 ${channel.name}`;
    return `# ${channel.name}`;
  };

  return (
    <div className="min-w-0 space-y-2">
      <select
        className="input min-w-0 text-sm sm:text-base"
        value=""
        onChange={(event) => addChannel(event.target.value)}
        disabled={loading}
      >
        <option value="">{loading ? 'Hämtar kanaler...' : 'Lägg till kanal/kategori...'}</option>
        {channels
          .filter((channel) => ['text', 'announcement', 'voice', 'category'].includes(channel.type))
          .filter((channel) => !ids.includes(String(channel.id)))
          .map((channel) => (
            <option key={channel.id} value={channel.id}>
              {channelLabel(channel.id)}
            </option>
          ))}
      </select>
      {ids.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {ids.map((channelId) => (
            <button
              key={channelId}
              type="button"
              className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-black text-slate-200 transition hover:border-rose-300/40 hover:text-rose-100"
              onClick={() => removeChannel(channelId)}
            >
              {channelLabel(channelId)} ×
            </button>
          ))}
        </div>
      )}
      <input
        className="input min-w-0 text-sm sm:text-base"
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        placeholder="123,456,789"
      />
      {help && <p className="text-xs leading-5 text-slate-500">{help}</p>}
    </div>
  );
}

function ConfigField({ label, children }) {
  return (
    <div className="block min-w-0">
      <span className="mb-2 block text-xs font-black uppercase tracking-widest text-slate-500">{label}</span>
      {children}
    </div>
  );
}

function ConfigToggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      className={`flex w-full min-w-0 max-w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-black transition sm:w-auto sm:min-w-32 ${
        checked
          ? 'border-emerald-300/30 bg-emerald-500/10 text-emerald-200'
          : 'border-white/10 bg-white/[0.03] text-slate-400'
      }`}
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
    >
      <span className="min-w-0 break-words">{label}</span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-emerald-400' : 'bg-slate-700'}`}>
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${checked ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}

function OwnerPortalSettingsPage() {
  const [state, setState] = useState({ loading: true, config: null, pages: [], accessLevels: [], updatedAt: null, updatedBy: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setState((current) => ({ ...current, loading: true }));
    try {
      const data = await api('/api/owner/portal-config');
      setState({
        loading: false,
        config: data.config,
        pages: data.pages || [],
        accessLevels: data.accessLevels || [],
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy
      });
      setError('');
    } catch (err) {
      setError(err.message);
      setState((current) => ({ ...current, loading: false }));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateConfig = (updater) => {
    setState((current) => ({ ...current, config: updater(current.config || {}) }));
  };

  const setGeneral = (key, value) => {
    updateConfig((config) => ({
      ...config,
      general: { ...(config.general || {}), [key]: value }
    }));
  };

  const setSecurity = (key, value) => {
    updateConfig((config) => ({
      ...config,
      security: { ...(config.security || {}), [key]: value }
    }));
  };

  const setPageValue = (key, field, value) => {
    updateConfig((config) => ({
      ...config,
      pages: {
        ...(config.pages || {}),
        [key]: {
          ...((config.pages || {})[key] || {}),
          [field]: value
        }
      }
    }));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const confirmationToken = await requestTwoFactorConfirmation(
        'owner-portal-config',
        'portal-config',
        'Skriv din Authenticator-kod för att spara portalinställningar och sidbehörigheter.\n\nÄndringen påverkar vilka menyer och sidor olika roller kan se.'
      );
      if (!confirmationToken) {
        setSaving(false);
        return;
      }
      const result = await api('/api/owner/portal-config', {
        method: 'PUT',
        body: JSON.stringify({ config: state.config, confirmationToken })
      });
      setState((current) => ({
        ...current,
        config: result.config,
        updatedAt: result.updatedAt,
        updatedBy: 'du'
      }));
      setNotice('Portalinställningar sparade. Menyer uppdateras vid nästa roll-/sidrefresh eller omladdning.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (state.loading) return <LoadingCard />;

  const config = state.config || {};
  const pagesByGroup = (state.pages || []).reduce((groups, page) => {
    const group = page.group || 'Övrigt';
    groups[group] = groups[group] || [];
    groups[group].push(page);
    return groups;
  }, {});
  const accessLevels = state.accessLevels?.length ? state.accessLevels : Object.entries(PORTAL_ACCESS_LABELS).map(([key, label]) => ({ key, label }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-cyan-300">Owner · Portal</p>
          <h1 className="mt-2 text-4xl font-black">Portalinställningar</h1>
          <p className="mt-2 max-w-3xl text-slate-400">
            Ändra globala portaltexter och styr vilka roller som ser olika sidor. Owner-sidor är låsta till Owner/Head of Development.
          </p>
          {(state.updatedAt || state.updatedBy) && (
            <p className="mt-2 text-xs font-bold uppercase tracking-widest text-slate-500">
              Senast sparad {formatDate(state.updatedAt)} {state.updatedBy ? `av ${state.updatedBy}` : ''}
            </p>
          )}
        </div>
        <LoadingButton className="btn-primary w-full justify-center sm:w-auto" loading={saving} loadingText="Sparar..." onClick={save}>
          <BadgeCheck size={18} /> Spara portalconfig
        </LoadingButton>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}

      <div className="rounded-3xl border border-amber-300/25 bg-amber-400/10 p-5 text-sm leading-6 text-amber-100">
        <p className="font-black">Säkerhetsmodell</p>
        <p className="mt-1 text-amber-100/80">
          Det här styr menyer och sidor i portalen. Backendens hårda rollskydd finns fortfarande kvar som säkerhetsnät, så en felaktig inställning kan inte ge känsliga API-rättigheter utan rätt grundroll.
        </p>
      </div>

      <section className="card space-y-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Texter</p>
          <h2 className="mt-1 text-2xl font-black">Grundinställningar</h2>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <ConfigField label="Portalnamn">
            <input className="input" value={config.general?.portalName || ''} onChange={(event) => setGeneral('portalName', event.target.value)} />
          </ConfigField>
          <ConfigField label="Underrubrik">
            <input className="input" value={config.general?.portalSubtitle || ''} onChange={(event) => setGeneral('portalSubtitle', event.target.value)} />
          </ConfigField>
          <ConfigField label="Supporttext">
            <textarea className="input min-h-24 resize-y" value={config.general?.supportNotice || ''} onChange={(event) => setGeneral('supportNotice', event.target.value)} />
          </ConfigField>
          <ConfigField label="Underhållsmeddelande">
            <textarea className="input min-h-24 resize-y" value={config.general?.maintenanceMessage || ''} onChange={(event) => setGeneral('maintenanceMessage', event.target.value)} />
          </ConfigField>
        </div>
      </section>

      <section className="card space-y-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Säkerhet</p>
          <h2 className="mt-1 text-2xl font-black">Beteende</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <ConfigToggle checked={config.security?.hideLockedMenuItems !== false} onChange={(value) => setSecurity('hideLockedMenuItems', value)} label="Dölj låsta menyer" />
          <ConfigToggle checked={config.security?.showPermissionHints !== false} onChange={(value) => setSecurity('showPermissionHints', value)} label="Visa behörighetstips" />
          <ConfigToggle checked={config.security?.confirmPermissionChanges !== false} onChange={(value) => setSecurity('confirmPermissionChanges', value)} label="Bekräfta sparning" />
        </div>
      </section>

      <section className="card space-y-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Behörigheter</p>
          <h2 className="mt-1 text-2xl font-black">Sidor och menyer</h2>
          <p className="mt-1 text-sm text-slate-400">Välj minsta roll per sida. Låsta owner-sidor kan inte sänkas.</p>
        </div>

        <div className="space-y-5">
          {Object.entries(pagesByGroup).map(([group, pages]) => (
            <div key={group} className="rounded-3xl border border-white/10 bg-white/[0.03] p-4">
              <h3 className="text-lg font-black">{group}</h3>
              <div className="mt-4 grid gap-3">
                {pages.map((page) => {
                  const permission = config.pages?.[page.key] || {};
                  return (
                    <div key={page.key} className="grid gap-3 rounded-2xl border border-white/10 bg-slate-950/25 p-4 xl:grid-cols-[1fr_12rem_10rem_10rem] xl:items-center light:bg-white">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-black">{page.label}</p>
                          {page.locked && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-200">Låst</span>}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{page.path}</p>
                      </div>
                      <select
                        className="input"
                        value={permission.minRole || page.defaultRole}
                        onChange={(event) => setPageValue(page.key, 'minRole', event.target.value)}
                        disabled={page.locked}
                      >
                        {accessLevels.map((level) => (
                          <option key={level.key} value={level.key}>{level.label}</option>
                        ))}
                      </select>
                      <ConfigToggle
                        checked={permission.enabled !== false}
                        onChange={(value) => setPageValue(page.key, 'enabled', value)}
                        label="Aktiv"
                      />
                      <ConfigToggle
                        checked={permission.showInMenu !== false}
                        onChange={(value) => setPageValue(page.key, 'showInMenu', value)}
                        label="Visa meny"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function OwnerRolesPage() {
  const [data, setData] = useState({ users: [], roles: [] });
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async (nextQuery = query) => {
    const suffix = nextQuery.trim() ? `?q=${encodeURIComponent(nextQuery.trim())}` : '';
    setData(await api(`/api/owner/roles${suffix}`));
  };

  useEffect(() => {
    void load().catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(query).catch((err) => setError(err.message));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const replaceUser = (updatedUser) => {
    setData((current) => ({
      ...current,
      users: current.users.map((user) => Number(user.id) === Number(updatedUser.id) ? updatedUser : user)
    }));
  };

  const toggleRole = async (user, role, enabled) => {
    setBusy(`${user.id}:${role.key}`);
    setError('');
    setNotice('');
    try {
      const result = await api(`/api/owner/roles/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: role.key, enabled })
      });
      replaceUser(result.user);
      setNotice(`${enabled ? 'Gav' : 'Tog bort'} ${role.label} för ${user.name}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const syncUser = async (user) => {
    setBusy(`${user.id}:sync`);
    setError('');
    setNotice('');
    try {
      const result = await api(`/api/owner/roles/${user.id}/sync`, { method: 'POST' });
      replaceUser(result.user);
      setNotice(`Discord-roller synkade för ${user.name}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const roleEnabled = (user, key) => {
    if (key === 'admin') return user.isAdmin;
    if (key === 'developer') return user.isDeveloper;
    if (key === 'staff') return user.isStaff;
    if (key === 'whitelist') return user.isWhitelisted;
    return false;
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-cyan-300">Owner</p>
        <h1 className="mt-2 text-4xl font-black">Roll & behörigheter</h1>
        <p className="mt-2 text-slate-400">Sök upp en användare först, se varför menyer syns och ge eller ta bort roller. Discord synkas när roll-ID finns konfigurerat.</p>
      </div>

      {error && <ErrorBox message={error} />}
      {notice && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">{notice}</div>}

      <div className="card">
        <label className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 light:bg-slate-50">
          <Search className="shrink-0 text-slate-500" size={20} />
          <input
            type="search"
            className="w-full bg-transparent py-4 outline-none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Sök minst två tecken: namn, Discord-ID eller roll..."
          />
          {query && <button type="button" onClick={() => setQuery('')} className="text-slate-500 hover:text-white" aria-label="Rensa sökning"><X size={18} /></button>}
        </label>
      </div>

      <div className="grid gap-4">
        {(data.users || []).map((user) => (
          <section className="card" key={user.id}>
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-black">{user.name}</h2>
                  <span className="rounded-full bg-cyan-500/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-cyan-200">{roleStyles[user.displayRole]?.label || user.displayRole}</span>
                </div>
                <p className="mt-1 text-sm text-slate-400">Discord-ID {user.discordId}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-black uppercase tracking-widest">
                  {[
                    ['Owner', user.isOwner],
                    ['Admin', user.isAdmin],
                    ['Dev', user.isDeveloper],
                    ['Staff', user.isStaff],
                    ['Whitelist', user.isWhitelisted]
                  ].map(([label, enabled]) => (
                    <span key={label} className={`rounded-full px-2.5 py-1 ${enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-500'}`}>{label}</span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Menyer: {[
                    user.canAccessDev && 'Utveckling',
                    user.canAccessAdmin && 'Admin',
                    user.canManageTickets && 'Staff',
                    user.canAccessWhitelist && 'Whitelist'
                  ].filter(Boolean).join(', ') || 'Inga särskilda menyer'}
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 xl:min-w-[28rem]">
                {(data.roles || []).map((role) => {
                  const enabled = roleEnabled(user, role.key);
                  return (
                    <LoadingButton
                      key={role.key}
                      className={enabled ? 'btn-danger justify-center' : 'btn-soft justify-center'}
                      loading={busy === `${user.id}:${role.key}`}
                      loadingText="Sparar..."
                      disabled={Boolean(busy) || user.isOwner}
                      onClick={() => toggleRole(user, role, !enabled)}
                    >
                      {enabled ? `Ta bort ${role.label}` : `Ge ${role.label}`}
                    </LoadingButton>
                  );
                })}
                <LoadingButton
                  className="btn-primary justify-center sm:col-span-2"
                  loading={busy === `${user.id}:sync`}
                  loadingText="Synkar..."
                  disabled={Boolean(busy)}
                  onClick={() => syncUser(user)}
                >
                  <RefreshCw size={17} /> Synka Discord-roller
                </LoadingButton>
              </div>
            </div>
            {user.isOwner && <p className="mt-4 text-xs font-bold text-amber-200">Owner-konton skyddas från rolländringar här.</p>}
          </section>
        ))}
        {data.users && !data.users.length && (
          <div className="card text-slate-400">
            {query.trim().length < 2 ? 'Sök minst två tecken för att visa användare.' : 'Inga användare hittades.'}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminToolSection({ title, description, tone = 'blue', items, navigate }) {
  const toneClasses = {
    blue: 'text-blue-300',
    cyan: 'text-cyan-300',
    emerald: 'text-emerald-300',
    amber: 'text-amber-300',
    rose: 'text-rose-300',
    red: 'text-red-300'
  };
  return (
    <section className="v7-tool-section space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`text-sm font-black uppercase tracking-[0.3em] ${toneClasses[tone] || toneClasses.blue}`}>{title}</p>
          <p className="mt-1 max-w-3xl text-sm font-semibold text-slate-500">{description}</p>
        </div>
        <span className="w-fit rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-black uppercase tracking-widest text-slate-500 light:border-slate-200 light:bg-white">
          {items.length} verktyg
        </span>
      </div>
      <div className="v7-tool-grid grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {items.map((item) => (
          <AdminCard
            key={item.path || item.title}
            {...item}
            onClick={() => navigate(item.path)}
          />
        ))}
      </div>
    </section>
  );
}

function AdminCard({ icon: Icon, title, text, onClick, badge, tone = 'blue' }) {
  const toneClasses = {
    blue: {
      icon: 'bg-blue-500/12 text-blue-300',
      badge: 'border-blue-300/20 bg-blue-500/10 text-blue-200',
      hover: 'hover:border-blue-300/35'
    },
    cyan: {
      icon: 'bg-cyan-500/12 text-cyan-300',
      badge: 'border-cyan-300/20 bg-cyan-500/10 text-cyan-200',
      hover: 'hover:border-cyan-300/35'
    },
    emerald: {
      icon: 'bg-emerald-500/12 text-emerald-300',
      badge: 'border-emerald-300/20 bg-emerald-500/10 text-emerald-200',
      hover: 'hover:border-emerald-300/35'
    },
    amber: {
      icon: 'bg-amber-500/12 text-amber-300',
      badge: 'border-amber-300/20 bg-amber-500/10 text-amber-200',
      hover: 'hover:border-amber-300/35'
    },
    rose: {
      icon: 'bg-rose-500/12 text-rose-300',
      badge: 'border-rose-300/20 bg-rose-500/10 text-rose-200',
      hover: 'hover:border-rose-300/35'
    },
    red: {
      icon: 'bg-red-500/12 text-red-300',
      badge: 'border-red-300/20 bg-red-500/10 text-red-200',
      hover: 'hover:border-red-300/35'
    }
  };
  const activeTone = toneClasses[tone] || toneClasses.blue;
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${activeTone.icon}`}>
          <Icon size={24} />
        </span>
        {badge && (
          <span className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-widest ${activeTone.badge}`}>
            {badge}
          </span>
        )}
      </div>
      <h2 className="mt-4 text-xl font-black leading-tight">{title}</h2>
      <p className="mt-2 min-h-[2.75rem] text-sm font-semibold leading-6 text-slate-400">{text}</p>
      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 light:border-slate-200">
        <span className="text-xs font-black uppercase tracking-widest text-slate-500">Öppna</span>
        <ChevronRight className="text-slate-500" size={18} />
      </div>
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`card v7-admin-card text-left transition hover:-translate-y-0.5 ${activeTone.hover}`}>
        {content}
      </button>
    );
  }
  return <div className="card v7-admin-card">{content}</div>;
}

function StatCard({ label, value, tone = 'blue' }) {
  const tones = {
    blue: 'text-blue-300',
    emerald: 'text-emerald-300',
    amber: 'text-amber-300',
    red: 'text-red-300'
  };
  return (
    <div className="card v7-stat-card">
      <p className="text-xs font-black uppercase tracking-widest text-slate-500">{label}</p>
      <p className={`mt-3 text-4xl font-black ${tones[tone] || tones.blue}`}>{Number(value || 0)}</p>
    </div>
  );
}

function DashboardTicketCard({ title, value, subtext, tone = 'blue', icon: Icon = Ticket, onClick }) {
  const tones = {
    blue: 'border-blue-400/20 bg-blue-500/5 text-blue-300',
    emerald: 'border-emerald-400/20 bg-emerald-500/5 text-emerald-300',
    amber: 'border-amber-400/20 bg-amber-500/5 text-amber-300',
    red: 'border-red-400/20 bg-red-500/5 text-red-300',
    cyan: 'border-cyan-400/20 bg-cyan-500/5 text-cyan-300'
  };
  return (
    <button type="button" onClick={onClick} className={`card v7-ticket-card border text-left transition hover:-translate-y-0.5 hover:border-white/25 ${tones[tone] || tones.blue}`}>
      <Icon size={28} />
      <p className="mt-4 text-xs font-black uppercase tracking-widest text-slate-500">{title}</p>
      <p className="mt-2 text-4xl font-black text-white light:text-slate-950">{Number(value || 0)}</p>
      <p className="mt-2 text-sm font-semibold text-slate-400">{subtext}</p>
    </button>
  );
}

function AdminStatsOverview({ navigate }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    api('/api/staff/stats').then(setData);
  }, []);

  if (!data) return <LoadingCard />;
  const { stats, recentTickets } = data;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-4">
        {Number(stats.pendingApplications || 0) > 0 && (
          <DashboardTicketCard
            title="Väntande ansökningar"
            value={stats.pendingApplications}
            subtext="Behöver adminbeslut"
            icon={Users}
            tone="emerald"
            onClick={() => navigate('/admin/applications')}
          />
        )}
        <DashboardTicketCard
          title="Oclaimade ärenden"
          value={stats.unclaimed_total}
          subtext="Ta ansvar innan de blir liggande"
          icon={BadgeCheck}
          tone={Number(stats.unclaimed_total || 0) > 0 ? 'amber' : 'emerald'}
          onClick={() => navigate('/admin/tickets')}
        />
        <DashboardTicketCard
          title="Överklaganden"
          value={stats.openAppeals}
          subtext="Väntar på staff/admin"
          icon={Shield}
          tone={Number(stats.openAppeals || 0) > 0 ? 'amber' : 'blue'}
          onClick={() => navigate('/admin/appeals')}
        />
        {Number(stats.dueBanReviews || 0) > 0 && (
          <DashboardTicketCard
            title="Ban review nu"
            value={stats.dueBanReviews}
            subtext="Permabans som ska granskas"
            icon={AlertTriangle}
            tone="red"
            onClick={() => navigate('/admin/ban-reviews')}
          />
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Öppna ärenden" value={stats.open} tone="emerald" />
        <StatCard label="Stängda ärenden" value={stats.closed} />
        <StatCard label="Senaste 24 timmarna" value={stats.last_24_hours} tone="cyan" />
        <StatCard label="Senaste 7 dagarna" value={stats.last_7_days} tone="amber" />
        <StatCard label="Registrerade spelare" value={stats.users} />
        <StatCard label="Anslutna i spelet" value={stats.onlinePlayers} tone="emerald" />
        <StatCard label="Frågor" value={stats.questions} />
        <StatCard label="Spelarrapporter" value={stats.player_reports} tone="amber" />
        {stats.bugsVisible && <StatCard label="Buggar" value={stats.bugs} tone="red" />}
        <StatCard label="Varningar / strikes" value={Number(stats.warnings || 0) + Number(stats.strikes || 0)} tone="red" />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <DashboardTicketCard
          title="Supportfrågor"
          value={stats.open_questions}
          subtext={`${Number(stats.unclaimed_questions || 0)} oclaimade`}
          icon={MessageSquare}
          tone="blue"
          onClick={() => navigate('/admin/tickets/questions')}
        />
        <DashboardTicketCard
          title="Spelarrapporter"
          value={stats.open_player_reports}
          subtext={`${Number(stats.unclaimed_player_reports || 0)} oclaimade`}
          icon={AlertTriangle}
          tone="amber"
          onClick={() => navigate('/admin/tickets/reports')}
        />
        <DashboardTicketCard
          title="Totalt oclaimade"
          value={stats.unclaimed_total}
          subtext="Öppna staffärenden utan ansvarig"
          icon={BadgeCheck}
          tone="cyan"
          onClick={() => navigate('/admin/tickets/questions')}
        />
      </div>

      <div className="card">
        <h2 className="text-2xl font-black">Senaste ärenden</h2>
        <div className="mt-4 space-y-2">
          {recentTickets.map((ticket) => (
            <button
              key={ticket.id}
              onClick={() => navigate(`/tickets/${ticket.id}`)}
              className="flex w-full flex-col gap-2 rounded-2xl bg-white/5 p-4 text-left transition hover:bg-white/10 light:bg-slate-50 light:hover:bg-slate-100 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-blue-300">
                  <span>#{ticket.id}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-black ${
                    ticket.category === 'player_report'
                      ? 'bg-amber-500/15 text-amber-300'
                      : ticket.category === 'bug'
                      ? 'bg-red-500/15 text-red-300'
                      : 'bg-blue-500/15 text-blue-300'
                  }`}>
                    {categoryLabels[ticket.category] || ticket.category}
                  </span>
                </p>
                <p className="mt-1 font-black">{ticket.title}</p>
                <p className="mt-1 text-xs text-slate-500">{ticket.global_name || ticket.username} · {formatDate(ticket.created_at)}</p>
              </div>
              <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${ticket.status === 'open' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-500/15 text-slate-300'}`}>
                {statusLabels[ticket.status]}
              </span>
            </button>
          ))}
          {recentTickets.length === 0 && <p className="text-slate-400">Inga ärenden ännu.</p>}
        </div>
      </div>
    </div>
  );
}

function StaffDashboard({ navigate }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Administration</p>
        <h1 className="mt-2 text-4xl font-black">Administrationspanel</h1>
        <p className="mt-2 text-slate-400">Ärendeöversikt, ticketköer, aktivitet och moderering.</p>
      </div>
      <AdminStatsOverview navigate={navigate} />
    </div>
  );
}

const liveMapCalibrationPoints = [
  { key: 'city-reference', label: 'Stadstest', x: 193.6728, y: -933.0394 },
  { key: 'north-reference', label: 'Norra testpunkten', x: 496.5082, y: 5601.5713 },
  { key: 'humane-reference', label: 'Humane Labs', x: 3546.1719, y: 3726.1333 },
  { key: 'docks-reference', label: 'Hamnen', x: 525.9966, y: -3284.8003 },
  { key: 'west-beach-reference', label: 'Västra stranden', x: -3046.4446, y: 22.6132 }
];

function LivePlayerMap() {
  const [data, setData] = useState({ online: false, players: [], markers: [], bounds: { minX: -4000, maxX: 4500, minY: -4500, maxY: 8000 } });
  const [selectedSource, setSelectedSource] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  const pendingViewRef = useRef(view);
  const viewFrameRef = useRef(null);
  const inertiaFrameRef = useRef(null);
  const [baseMap, setBaseMap] = useState('satellite');
  const [showCalibration, setShowCalibration] = useState(false);
  const dragRef = useRef(null);
  const activePointersRef = useRef(new Map());
  const mapViewportRef = useRef(null);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const externalGtaSatelliteUrl = 'https://www.bragitoff.com/wp-content/uploads/2015/11/GTAV-HD-MAP-satellite.jpg';
  const tileBasePath = '/map-tiles/gta';
  const baseMapOptions = [
    { value: 'satellite', label: 'Satellite', folder: 'Satellite' },
    { value: 'roadmap', label: 'Road', folder: 'Roadmap' },
    { value: 'atlas', label: 'Atlas', folder: 'Atlas' }
  ];
  const markerPalette = {
    amber: { bg: '#fbbf24', border: '#fef3c7', text: '#020617', shadow: 'rgba(251,191,36,.7)' },
    cyan: { bg: '#22d3ee', border: '#cffafe', text: '#020617', shadow: 'rgba(34,211,238,.7)' },
    emerald: { bg: '#34d399', border: '#d1fae5', text: '#020617', shadow: 'rgba(52,211,153,.7)' },
    blue: { bg: '#60a5fa', border: '#dbeafe', text: '#020617', shadow: 'rgba(96,165,250,.7)' },
    rose: { bg: '#fb7185', border: '#ffe4e6', text: '#020617', shadow: 'rgba(251,113,133,.7)' },
    violet: { bg: '#a78bfa', border: '#ede9fe', text: '#020617', shadow: 'rgba(167,139,250,.7)' }
  };
  const selectedBaseMap = baseMapOptions.find((option) => option.value === baseMap) || baseMapOptions[0];
  const minMapZoom = 1;
  const maxMapZoom = 24;

  const load = () => api('/api/dev/live-players')
    .then((next) => {
      setData(next);
      setError('');
      setSelectedSource((current) => (
        current && next.players.some((player) => player.source === current)
          ? current
          : next.players[0]?.source || null
      ));
    })
    .catch((err) => setError(err.message));

  useEffect(() => {
    viewRef.current = view;
    pendingViewRef.current = view;
  }, [view]);

  useEffect(() => () => {
    if (viewFrameRef.current) cancelAnimationFrame(viewFrameRef.current);
    if (inertiaFrameRef.current) cancelAnimationFrame(inertiaFrameRef.current);
  }, []);

  useEffect(() => {
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void load();
    const timer = window.setInterval(refreshVisible, 3000);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, []);

  useEffect(() => {
    const element = mapViewportRef.current;
    if (!element) return undefined;
    const syncSize = () => {
      const rect = element.getBoundingClientRect();
      setMapSize({
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height))
      });
    };
    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const bounds = data.bounds || { minX: -4000, maxX: 4500, minY: -4500, maxY: 8000 };
  const mapArtworkUrl = data.mapImageUrl || externalGtaSatelliteUrl;
  const mapContentSize = Math.max(mapSize.width, mapSize.height, 1);
  const mapContentLeft = (mapSize.width - mapContentSize) / 2;
  const mapContentTop = (mapSize.height - mapContentSize) / 2;
  const tileZoom = Math.max(2, Math.min(7, Math.ceil(Math.log2((mapContentSize * Math.max(1, view.zoom)) / 210))));
  const tileCount = 2 ** tileZoom;
  const visibleTiles = useMemo(() => {
    if (data.mapImageUrl || !mapSize.width || !mapSize.height) return [];
    const tileWidth = mapContentSize / tileCount;
    const tileHeight = mapContentSize / tileCount;
    const zoom = Math.max(1, view.zoom);
    const shiftedLeft = mapContentLeft + view.x;
    const shiftedTop = mapContentTop + view.y;
    const visibleLeft = ((0 - shiftedLeft - (mapContentSize / 2)) / zoom) + (mapContentSize / 2);
    const visibleRight = ((mapSize.width - shiftedLeft - (mapContentSize / 2)) / zoom) + (mapContentSize / 2);
    const visibleTop = ((0 - shiftedTop - (mapContentSize / 2)) / zoom) + (mapContentSize / 2);
    const visibleBottom = ((mapSize.height - shiftedTop - (mapContentSize / 2)) / zoom) + (mapContentSize / 2);
    const minX = Math.max(0, Math.floor(Math.min(visibleLeft, visibleRight) / tileWidth) - 1);
    const maxX = Math.min(tileCount - 1, Math.ceil(Math.max(visibleLeft, visibleRight) / tileWidth) + 1);
    const minY = Math.max(0, Math.floor(Math.min(visibleTop, visibleBottom) / tileHeight) - 1);
    const maxY = Math.min(tileCount - 1, Math.ceil(Math.max(visibleTop, visibleBottom) / tileHeight) + 1);
    const nextTiles = [];
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        nextTiles.push({
          x,
          y,
          left: Math.floor(shiftedLeft + (((x * tileWidth) - (mapContentSize / 2)) * zoom) + (mapContentSize / 2)),
          top: Math.floor(shiftedTop + (((y * tileHeight) - (mapContentSize / 2)) * zoom) + (mapContentSize / 2)),
          width: Math.ceil(tileWidth * zoom) + 1,
          height: Math.ceil(tileHeight * zoom) + 1
        });
      }
    }
    return nextTiles;
  }, [data.mapImageUrl, mapContentLeft, mapContentSize, mapContentTop, mapSize.height, mapSize.width, tileCount, view.x, view.y, view.zoom]);
  const resolveMapPercent = (target, index = 0) => {
    const x = Number(target.x);
    const y = Number(target.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return {
        left: 8 + ((index % 6) * 7),
        top: 10 + (Math.floor(index / 6) * 7)
      };
    }
    const width = Math.max(1, bounds.maxX - bounds.minX);
    const height = Math.max(1, bounds.maxY - bounds.minY);
    return {
      left: Math.max(0, Math.min(100, ((x - bounds.minX) / width) * 100)),
      top: Math.max(0, Math.min(100, (1 - ((y - bounds.minY) / height)) * 100))
    };
  };
  const mapPosition = (player, index = 0) => {
    const position = resolveMapPercent(player, index);
    return {
      left: `${position.left}%`,
      top: `${position.top}%`
    };
  };
  const clampNumber = (value, min, max) => Math.max(min, Math.min(max, value));
  const clampView = (nextView) => {
    const zoom = clampNumber(Number(nextView.zoom) || minMapZoom, minMapZoom, maxMapZoom);
    const clampAxis = (offset, viewportLength, contentOffset) => {
      if (!viewportLength || !mapContentSize) return 0;
      const minOffset = viewportLength - contentOffset - ((mapContentSize * (1 + zoom)) / 2);
      const maxOffset = -contentOffset - ((mapContentSize * (1 - zoom)) / 2);
      return clampNumber(offset, Math.min(minOffset, maxOffset), Math.max(minOffset, maxOffset));
    };
    return {
      zoom,
      x: clampAxis(Number(nextView.x) || 0, mapSize.width, mapContentLeft),
      y: clampAxis(Number(nextView.y) || 0, mapSize.height, mapContentTop)
    };
  };
  const commitView = (nextView) => {
    const resolved = typeof nextView === 'function' ? nextView(viewRef.current) : nextView;
    const clamped = clampView(resolved);
    viewRef.current = clamped;
    pendingViewRef.current = clamped;
    if (viewFrameRef.current) return;
    viewFrameRef.current = requestAnimationFrame(() => {
      viewFrameRef.current = null;
      setView(pendingViewRef.current);
    });
  };
  const cancelInertia = () => {
    if (inertiaFrameRef.current) cancelAnimationFrame(inertiaFrameRef.current);
    inertiaFrameRef.current = null;
  };
  const startInertia = (velocity = { x: 0, y: 0 }) => {
    cancelInertia();
    let vx = Number(velocity.x || 0) * 16;
    let vy = Number(velocity.y || 0) * 16;
    if (Math.hypot(vx, vy) < 0.6) return;
    const step = () => {
      vx *= 0.91;
      vy *= 0.91;
      if (Math.hypot(vx, vy) < 0.18) {
        inertiaFrameRef.current = null;
        return;
      }
      commitView((current) => ({
        ...current,
        x: current.x + vx,
        y: current.y + vy
      }));
      inertiaFrameRef.current = requestAnimationFrame(step);
    };
    inertiaFrameRef.current = requestAnimationFrame(step);
  };
  const zoomViewAtPoint = (startView, nextZoom, pointX = mapSize.width / 2, pointY = mapSize.height / 2) => {
    const startZoom = Math.max(1, startView.zoom || 1);
    const zoom = clampNumber(Number(nextZoom) || startZoom, minMapZoom, maxMapZoom);
    const left = mapContentLeft + startView.x;
    const top = mapContentTop + startView.y;
    const mapX = ((pointX - left - (mapContentSize / 2)) / startZoom) + (mapContentSize / 2);
    const mapY = ((pointY - top - (mapContentSize / 2)) / startZoom) + (mapContentSize / 2);
    const nextLeft = pointX - (mapContentSize / 2) - ((mapX - (mapContentSize / 2)) * zoom);
    const nextTop = pointY - (mapContentSize / 2) - ((mapY - (mapContentSize / 2)) * zoom);
    return clampView({
      zoom,
      x: nextLeft - mapContentLeft,
      y: nextTop - mapContentTop
    });
  };
  const setZoomAtViewportPoint = (nextZoom, pointX = mapSize.width / 2, pointY = mapSize.height / 2) => {
    cancelInertia();
    commitView((current) => zoomViewAtPoint(current, nextZoom, pointX, pointY));
  };
  const setZoom = (nextZoom) => {
    setZoomAtViewportPoint(nextZoom);
  };
  const resetView = () => {
    cancelInertia();
    commitView({ zoom: minMapZoom, x: 0, y: 0 });
  };
  const zoomAtCenter = (factor) => {
    cancelInertia();
    commitView((current) => zoomViewAtPoint(current, current.zoom * factor));
  };
  const focusPlayer = (player = selected) => {
    focusMapTarget(player);
  };
  const focusMapTarget = (target) => {
    if (!target) return;
    const { left, top } = resolveMapPercent(target);
    const zoom = Math.max(4, view.zoom);
    const mapX = (left / 100) * mapContentSize;
    const mapY = (top / 100) * mapContentSize;
    cancelInertia();
    commitView({
      zoom,
      x: (mapSize.width / 2) - (mapContentSize / 2) - ((mapX - (mapContentSize / 2)) * zoom) - mapContentLeft,
      y: (mapSize.height / 2) - (mapContentSize / 2) - ((mapY - (mapContentSize / 2)) * zoom) - mapContentTop
    });
  };
  const getRelativePoint = (event) => {
    const rect = mapViewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: mapSize.width / 2, y: mapSize.height / 2 };
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  };
  const getPinchState = () => {
    const points = Array.from(activePointersRef.current.values());
    if (points.length < 2) return null;
    const [first, second] = points;
    const center = {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2
    };
    const distance = Math.hypot(first.x - second.x, first.y - second.y);
    return { center, distance: Math.max(1, distance) };
  };
  const startDrag = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    cancelInertia();
    const point = getRelativePoint(event);
    activePointersRef.current.set(event.pointerId, point);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const pinch = getPinchState();
    if (pinch) {
      dragRef.current = {
        mode: 'pinch',
        startDistance: pinch.distance,
        startCenter: pinch.center,
        startView: viewRef.current
      };
      return;
    }
    dragRef.current = {
      mode: 'drag',
      pointerId: event.pointerId,
      startX: point.x,
      startY: point.y,
      startView: viewRef.current,
      lastPoint: { ...point, time: performance.now() },
      velocity: { x: 0, y: 0 }
    };
  };
  const moveDrag = (event) => {
    if (!activePointersRef.current.has(event.pointerId)) return;
    const point = getRelativePoint(event);
    activePointersRef.current.set(event.pointerId, point);
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === 'pinch') {
      const pinch = getPinchState();
      if (!pinch) return;
      const zoomed = zoomViewAtPoint(
        drag.startView,
        drag.startView.zoom * (pinch.distance / drag.startDistance),
        drag.startCenter.x,
        drag.startCenter.y
      );
      commitView({
        ...zoomed,
        x: zoomed.x + (pinch.center.x - drag.startCenter.x),
        y: zoomed.y + (pinch.center.y - drag.startCenter.y)
      });
      return;
    }
    if (drag.pointerId !== event.pointerId) return;
    const now = performance.now();
    const previous = drag.lastPoint || { x: drag.startX, y: drag.startY, time: now };
    const dt = Math.max(8, now - previous.time);
    drag.velocity = {
      x: (point.x - previous.x) / dt,
      y: (point.y - previous.y) / dt
    };
    drag.lastPoint = { ...point, time: now };
    commitView({
      ...drag.startView,
      x: drag.startView.x + (point.x - drag.startX),
      y: drag.startView.y + (point.y - drag.startY)
    });
  };
  const stopDrag = (event) => {
    const drag = dragRef.current;
    activePointersRef.current.delete(event.pointerId);
    if (dragRef.current?.mode === 'pinch' && activePointersRef.current.size === 1) {
      const [[pointerId, point]] = Array.from(activePointersRef.current.entries());
      dragRef.current = {
        mode: 'drag',
        pointerId,
        startX: point.x,
        startY: point.y,
        startView: viewRef.current
      };
      return;
    }
    if (drag?.pointerId === event.pointerId || activePointersRef.current.size === 0) {
      dragRef.current = null;
      if (drag?.mode === 'drag') startInertia(drag.velocity);
    }
  };
  const handleMapWheel = (event) => {
    event.preventDefault();
    cancelInertia();
    const point = getRelativePoint(event);
    const factor = Math.exp(-event.deltaY * 0.0011);
    commitView((current) => zoomViewAtPoint(current, current.zoom * factor, point.x, point.y));
  };
  const handleMapDoubleClick = (event) => {
    event.preventDefault();
    cancelInertia();
    const point = getRelativePoint(event);
    commitView((current) => zoomViewAtPoint(current, current.zoom * (event.shiftKey ? 0.5 : 2), point.x, point.y));
  };

  useEffect(() => {
    const element = mapViewportRef.current;
    if (!element) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      event.stopPropagation();
      handleMapWheel(event);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [mapSize.width, mapSize.height, mapContentSize, mapContentLeft, mapContentTop]);

  const selected = data.players.find((player) => player.source === selectedSource);
  const filteredPlayers = data.players.filter((player) => {
    const query = search.trim().toLowerCase();
    return !query
      || player.name.toLowerCase().includes(query)
      || String(player.source).includes(query)
      || (player.jobLabel || '').toLowerCase().includes(query)
      || (player.discordName || '').toLowerCase().includes(query)
      || (player.discordUsername || '').toLowerCase().includes(query);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-blue-300">FiveM-utveckling</p>
          <h1 className="mt-2 text-4xl font-black">Livekarta</h1>
          <p className="mt-2 text-slate-400">Spelare, positioner, jobb och status uppdateras var tredje sekund.</p>
        </div>
        <div className={`rounded-full px-4 py-2 text-sm font-black ${data.online ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
          {data.online ? `${data.players.length} anslutna` : 'Ingen telemetri'}
        </div>
      </div>
      {error && <ErrorBox message={error} />}

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="card p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-cyan-300">{data.mapImageUrl ? 'Egen GTA-karta' : `GTA V ${selectedBaseMap.label} tiles`}</p>
              <p className="text-sm text-slate-400">Dra kartan, zooma och klicka på spelare. Tiles håller bilden skarp vid zoom.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!data.mapImageUrl && (
                <div className="flex rounded-2xl border border-white/10 bg-white/5 p-1">
                  {baseMapOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`rounded-xl px-3 py-2 text-sm font-black ${baseMap === option.value ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-400 hover:text-white'}`}
                      onClick={() => setBaseMap(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className="btn-soft px-3 py-2" onClick={() => setZoom(view.zoom - 0.5)} disabled={view.zoom <= minMapZoom}>−</button>
              <span className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-black text-slate-300">{Math.round(view.zoom * 100)}%</span>
              <button type="button" className="btn-soft px-3 py-2" onClick={() => setZoom(view.zoom + 0.5)} disabled={view.zoom >= maxMapZoom}>+</button>
              <input
                className="h-10 w-32 accent-cyan-300"
                type="range"
                min={minMapZoom}
                max={maxMapZoom}
                step="0.1"
                value={view.zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
                aria-label="Zoom"
              />
              <button type="button" className="btn-soft px-3 py-2" onClick={resetView}>Reset</button>
              <button type="button" className="btn-soft px-3 py-2" onClick={() => focusPlayer()} disabled={!selected}>Fokusera</button>
              <button
                type="button"
                className={`btn-soft px-3 py-2 ${showCalibration ? 'border-amber-300/40 text-amber-200' : ''}`}
                onClick={() => setShowCalibration((value) => !value)}
              >
                Kalibrering
              </button>
            </div>
          </div>
          <div className="mb-3 grid gap-2 sm:grid-cols-4">
            {[
              ['− Zooma ut', () => zoomAtCenter(0.55), view.zoom <= minMapZoom],
              ['+ Zooma in', () => zoomAtCenter(1.8), view.zoom >= maxMapZoom],
              ['Visa hela kartan', resetView, false],
              ['Fokusera spelare', () => focusPlayer(), !selected]
            ].map(([label, action, disabled]) => (
              <button key={label} type="button" className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-black text-slate-300 transition hover:border-cyan-300/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40" onClick={action} disabled={disabled}>
                {label}
              </button>
            ))}
          </div>
          <div
              ref={mapViewportRef}
              className="relative h-[68vh] min-h-[540px] touch-none select-none overflow-hidden rounded-[2rem] border border-cyan-300/15 bg-[radial-gradient(circle_at_50%_45%,rgba(20,184,166,.16),rgba(2,6,23,.96)_58%,#020617)] shadow-[0_30px_120px_rgba(0,0,0,.45)] sm:h-[76vh] light:border-slate-200"
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={stopDrag}
              onPointerCancel={stopDrag}
              onDoubleClick={handleMapDoubleClick}
            >
              <div className="pointer-events-none absolute inset-0 z-[5] opacity-[0.16] [background-image:linear-gradient(rgba(255,255,255,.16)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.16)_1px,transparent_1px)] [background-size:80px_80px]" />
              <div className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(circle_at_center,transparent_52%,rgba(2,6,23,.62)_100%)]" />
              {!data.mapImageUrl && (
                <div className="pointer-events-none absolute inset-0 z-0 bg-slate-950">
                  {visibleTiles.map((tile) => (
                    <img
                      key={`${selectedBaseMap.folder}-${tileZoom}-${tile.x}-${tile.y}`}
                      src={`${tileBasePath}/${selectedBaseMap.folder}/${tileZoom}_${tile.x}_${tile.y}.jpg`}
                      alt=""
                      draggable={false}
                      className="absolute select-none"
                      style={{
                        left: `${tile.left}px`,
                        top: `${tile.top}px`,
                        width: `${tile.width}px`,
                        height: `${tile.height}px`,
                        imageRendering: baseMap === 'satellite' ? 'auto' : 'crisp-edges'
                      }}
                    />
                  ))}
                </div>
              )}
              <div
                className="absolute z-10 cursor-grab active:cursor-grabbing"
                style={{
                  left: `${mapContentLeft + view.x}px`,
                  top: `${mapContentTop + view.y}px`,
                  width: `${mapContentSize}px`,
                  height: `${mapContentSize}px`,
                  transform: `scale(${view.zoom})`,
                  transformOrigin: '50% 50%',
                  transition: dragRef.current ? 'none' : 'transform 160ms ease, left 160ms ease, top 160ms ease'
                }}
              >
                {data.mapImageUrl ? (
                  <div
                    className="absolute inset-0 bg-cover bg-center"
                    style={{
                      backgroundImage: `linear-gradient(rgba(4,8,18,.06),rgba(4,8,18,.18)),url("${mapArtworkUrl}")`
                    }}
                  />
                ) : null}
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_58%,rgba(2,6,23,.5))]" />
                <div className="pointer-events-none absolute left-4 top-4 rounded-2xl border border-cyan-300/20 bg-slate-950/70 px-3 py-2 text-xs font-black uppercase tracking-widest text-cyan-200 backdrop-blur">
                  N
                </div>

                {showCalibration && liveMapCalibrationPoints.map((point, index) => (
                  <div
                    key={point.key}
                    className="pointer-events-none absolute z-20"
                    style={{
                      ...mapPosition(point, index),
                      transform: `translate(-50%, -50%) scale(${1 / view.zoom})`
                    }}
                    title={`${point.label}: ${point.x}, ${point.y}`}
                  >
                    <div className="grid h-8 w-8 place-items-center rounded-full border-2 border-amber-100 bg-amber-400 text-xs font-black text-slate-950 shadow-[0_0_24px_rgba(251,191,36,.65)]">
                      +
                    </div>
                    <div className="absolute left-1/2 top-full mt-2 min-w-max -translate-x-1/2 rounded-full border border-amber-200/30 bg-slate-950/90 px-2 py-1 text-[10px] font-black text-amber-100 shadow-lg">
                      {point.label}
                    </div>
                  </div>
                ))}

                {(data.markers || []).map((marker, index) => {
                  const palette = markerPalette[marker.color] || markerPalette.amber;
                  return (
                    <button
                      key={marker.id}
                      type="button"
                      className="absolute z-30 grid h-10 w-10 place-items-center rounded-full border-2 text-xs font-black shadow-lg transition hover:z-40"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => focusMapTarget(marker)}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        focusMapTarget(marker);
                      }}
                      style={{
                        ...mapPosition(marker, index),
                        transform: `translate(-50%, -50%) scale(${1 / view.zoom})`,
                        backgroundColor: palette.bg,
                        borderColor: palette.border,
                        color: palette.text,
                        boxShadow: `0 0 26px ${palette.shadow}`
                      }}
                      title={`${marker.label}: ${Number(marker.x).toFixed(2)}, ${Number(marker.y).toFixed(2)}, ${Number(marker.z || 0).toFixed(2)}`}
                    >
                      <MapPinned className="h-5 w-5" />
                      <span className="pointer-events-none absolute left-1/2 top-full mt-2 max-w-[170px] -translate-x-1/2 truncate rounded-full border border-white/10 bg-slate-950/90 px-2 py-1 text-[10px] font-black text-white shadow-lg backdrop-blur">
                        {marker.label}
                      </span>
                    </button>
                  );
                })}

                {filteredPlayers.map((player, index) => (
                  <button
                    key={player.source}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => setSelectedSource(player.source)}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      setSelectedSource(player.source);
                      focusPlayer(player);
                    }}
                    className={`absolute z-30 grid h-14 w-14 place-items-center rounded-full border-2 text-xs font-black shadow-lg transition hover:z-40 ${selectedSource === player.source ? 'border-white bg-blue-500 text-white shadow-[0_0_34px_rgba(59,130,246,.9)]' : 'border-cyan-200 bg-slate-950/95 text-cyan-100 shadow-[0_0_22px_rgba(34,211,238,.35)]'}`}
                    style={{
                      ...mapPosition(player, index),
                      transform: `translate(-50%, -50%) scale(${1 / view.zoom})`
                    }}
                    title={`${player.name} · ${Math.round(player.x)}, ${Math.round(player.y)}`}
                  >
                    {selectedSource === player.source && <span className="pointer-events-none absolute -inset-2 rounded-full bg-blue-400/25 animate-ping" />}
                    <PrivacyImage src={player.discordAvatarUrl} alt="" loading="lazy" decoding="async" className="relative h-full w-full rounded-full object-cover" />
                    <span className="absolute -bottom-2 -right-2 rounded-full border border-cyan-300 bg-slate-950 px-1.5 py-0.5 text-[9px] text-cyan-200">{player.source}</span>
                    <span className="pointer-events-none absolute left-1/2 top-full mt-2 max-w-[150px] -translate-x-1/2 truncate rounded-full border border-white/10 bg-slate-950/90 px-2 py-1 text-[10px] font-black text-white shadow-lg backdrop-blur">
                      {player.name}
                    </span>
                    <span
                      className="absolute -top-2 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[5px] border-b-[10px] border-x-transparent border-b-cyan-200"
                      style={{ transform: `translateX(-50%) rotate(${player.heading || 0}deg)`, transformOrigin: '50% 14px' }}
                    />
                  </button>
                ))}
              </div>

            <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2">
              <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs font-bold text-slate-300 backdrop-blur">
                  Dra för att flytta · Scrolla för zoom · Dubbelklick zoomar
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs font-bold text-slate-300 backdrop-blur">
                  {filteredPlayers.length}/{data.players.length} spelare · {(data.markers || []).length} markörer
                </div>
              </div>
            </div>
        </div>

        <div className="space-y-4">
          <div className="card p-3">
            <input className="input" placeholder="Sök namn, ID eller jobb..." value={search} onChange={(event) => setSearch(event.target.value)} />
            <div className="mt-3 max-h-[390px] space-y-2 overflow-y-auto">
              {filteredPlayers.map((player) => (
                <button
                  key={player.source}
                  onClick={() => setSelectedSource(player.source)}
                  className={`w-full rounded-2xl p-3 text-left transition ${selectedSource === player.source ? 'bg-blue-500/15' : 'bg-white/5 hover:bg-white/10 light:bg-slate-50 light:hover:bg-slate-100'}`}
                >
                  <div className="flex items-center gap-3">
                    <PrivacyImage src={player.discordAvatarUrl} alt="" loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-black">{player.name}</p>
                      <p className="truncate text-xs text-blue-300">{player.discordName || player.discordUsername}</p>
                    </div>
                    <span className="rounded-full bg-blue-500/15 px-2 py-1 text-xs font-black text-blue-300">ID {player.source}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{player.jobLabel || 'Inget jobb'} · {player.ping} ms</p>
                </button>
              ))}
              {filteredPlayers.length === 0 && <p className="p-3 text-sm text-slate-500">Inga spelare hittades.</p>}
            </div>
          </div>

          {selected && (
            <div className="card">
              <p className="text-xs font-black uppercase tracking-widest text-blue-300">Vald spelare</p>
              <div className="mt-3 flex items-center gap-3">
                <PrivacyImage src={selected.discordAvatarUrl} alt="" className="h-14 w-14 rounded-2xl object-cover" />
                <div className="min-w-0">
                  <h2 className="truncate text-2xl font-black">{selected.name}</h2>
                  <p className="truncate text-sm text-blue-300">{selected.discordName}{selected.discordUsername ? ` · @${selected.discordUsername}` : ''}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <Info title="Server-ID" value={selected.source} compact />
                <Info title="Ping" value={`${selected.ping} ms`} compact />
                <Info title="Jobb" value={selected.jobLabel || '-'} compact />
                <Info title="Tjänstestatus" value={selected.onDuty ? 'I tjänst' : 'Ej i tjänst'} compact />
                <Info title="Hälsa" value={selected.health} compact />
                <Info title="Höjd" value={Math.round(selected.z)} compact />
              </div>
              <p className="mt-4 text-xs text-slate-500">
                X {selected.x.toFixed(1)} · Y {selected.y.toFixed(1)} · Z {selected.z.toFixed(1)}
              </p>
              {selected.discordProfileUrl && (
                <a className="btn-soft mt-4 w-full" href={selected.discordProfileUrl} target="_blank" rel="noreferrer">
                  Öppna Discord-profil
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function IngameReports() {
  const [reports, setReports] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const loadReports = () => api('/api/staff/reports').then((data) => {
    setReports(data.reports || []);
    setSelectedId((current) => current || data.reports?.[0]?.id || null);
  });
  const loadDetail = (id = selectedId) => {
    if (!id) return Promise.resolve();
    return api(`/api/staff/reports/${id}`).then(setDetail);
  };

  useEffect(() => {
    loadReports().catch((err) => setError(err.message));
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      loadReports().catch(() => {});
      if (selectedId) loadDetail(selectedId).catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [selectedId]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId).catch((err) => setError(err.message));
  }, [selectedId]);

  const runAction = async (path, body) => {
    if (busyAction) return false;
    setBusyAction(path);
    setError('');
    try {
      await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
      await Promise.all([loadReports(), loadDetail()]);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusyAction('');
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    if (!reply.trim() || !selectedId) return;
    const sent = await runAction(`/api/staff/reports/${selectedId}/reply`, { message: reply });
    if (sent) setReply('');
  };

  const statusNames = { open: 'Öppen', claimed: 'Claimad', closed: 'Stängd' };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">FiveM-personal</p>
        <h1 className="mt-2 text-4xl font-black">Spelrapporter</h1>
        <p className="mt-2 text-slate-400">Rapporter från spelet visas direkt. Webbsvar skickas tillbaka till spelaren i spelet.</p>
      </div>
      {error && <ErrorBox message={error} />}

      <div className="grid min-h-[620px] gap-5 lg:grid-cols-[340px_1fr]">
        <div className="card h-fit space-y-2 p-3">
          {reports.map((report) => (
            <button
              key={report.id}
              onClick={() => setSelectedId(report.id)}
              className={`w-full rounded-2xl border p-4 text-left transition ${Number(selectedId) === Number(report.id) ? 'border-blue-400/35 bg-blue-500/15' : 'border-transparent bg-white/5 hover:bg-white/10 light:bg-slate-50 light:hover:bg-slate-100'}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-black">
                  <span className={report.is_online ? 'text-emerald-300' : 'text-slate-500'}>{report.is_online ? '●' : '○'}</span>
                  {' '}#{report.id} · {report.reporter_name}
                </span>
                <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase ${report.status === 'open' ? 'bg-red-500/15 text-red-300' : report.status === 'claimed' ? 'bg-amber-500/15 text-amber-300' : 'bg-slate-500/15 text-slate-300'}`}>
                  {statusNames[report.status] || report.status}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-400">{report.message}</p>
              <p className="mt-2 text-xs text-slate-500">{formatDate(report.updated_at)}</p>
            </button>
          ))}
          {reports.length === 0 && <p className="p-4 text-sm text-slate-400">Inga rapporter ännu.</p>}
        </div>

        {detail ? (
          <div className="space-y-4">
            <div className="card">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-bold text-blue-300">Rapport #{detail.report.id}</p>
                  <h2 className="mt-1 text-2xl font-black">{detail.report.reporter_name}</h2>
                  <p className="mt-2 text-xs text-slate-500">
                    Discord: {detail.report.reporter_discord_id} · {detail.report.is_online ? `Online · ID ${detail.report.player_source}` : 'Offline'}
                  </p>
                  {detail.report.claimed_name && <p className="mt-2 text-sm font-bold text-amber-300">Hanteras av {detail.report.claimed_name}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {detail.report.status !== 'closed' && (
                    <LoadingButton
                      loading={busyAction.includes(`/reports/${detail.report.id}/claim`)}
                      loadingText="Claimar..."
                      className="btn-soft"
                      disabled={Boolean(busyAction)}
                      onClick={() => runAction(`/api/staff/reports/${detail.report.id}/claim`)}
                    >
                      Claima
                    </LoadingButton>
                  )}
                  <button
                    className="btn-soft"
                    disabled={Boolean(busyAction)}
                    onClick={() => runAction(`/api/staff/reports/${detail.report.id}/status`, { status: detail.report.status === 'closed' ? 'open' : 'closed' })}
                  >
                    {busyAction.includes(`/reports/${detail.report.id}/status`) ? 'Sparar...' : (detail.report.status === 'closed' ? 'Öppna igen' : 'Stäng')}
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {detail.messages.map((message) => (
                <div key={message.id} className={`card ${message.author_type === 'staff' ? 'border-blue-400/25 bg-blue-500/10' : ''}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-black">{message.author_name} {message.author_type === 'staff' && <span className="text-blue-300">· Personal</span>}</p>
                    <span className="text-xs text-slate-500">{message.origin === 'web' ? 'Webb' : 'Ingame'} · {formatDate(message.created_at)}</span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-slate-300 light:text-slate-700">{message.message}</p>
                </div>
              ))}
            </div>

            {detail.report.status !== 'closed' && (
              <form onSubmit={sendReply} className="card space-y-3">
                <TextArea label="Svara spelaren i spelet" value={reply} onChange={setReply} required rows={4} />
                <LoadingButton loading={busyAction.includes('/reply')} loadingText="Skickar svar..." className="btn-primary" disabled={Boolean(busyAction)}><Send size={18} /> Skicka svar</LoadingButton>
              </form>
            )}
          </div>
        ) : (
          <div className="card grid place-items-center text-slate-400">Välj en rapport.</div>
        )}
      </div>
    </div>
  );
}

function ModerationEvidence({ images }) {
  if (!Array.isArray(images) || images.length === 0) return null;
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {images.map((src) => (
        <a key={src} href={src} target="_blank" rel="noreferrer" className="overflow-hidden rounded-2xl border border-white/10 bg-black/20">
          <img loading="lazy" decoding="async" src={src} alt="Bildbevis" className="aspect-video w-full object-cover transition hover:scale-105" />
        </a>
      ))}
    </div>
  );
}

function SearchablePlayerSelect({ users, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const selected = users.find((entry) => String(entry.id) === String(value));
  const normalizedQuery = query.trim().toLocaleLowerCase('sv');
  const filtered = users.filter((entry) => {
    if (!normalizedQuery) return true;
    return [
      entry.global_name,
      entry.username,
      entry.discord_id,
      entry.source,
      entry.jobLabel
    ].some((field) => String(field || '').toLocaleLowerCase('sv').includes(normalizedQuery));
  });
  const online = filtered.filter((entry) => entry.online);
  const offline = filtered.filter((entry) => !entry.online);

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, []);

  const openList = () => {
    setOpen(true);
    setQuery('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const choose = (entry) => {
    onChange(String(entry.id));
    setQuery('');
    setOpen(false);
  };

  const renderGroup = (title, entries, onlineGroup) => {
    if (!entries.length) return null;
    return (
      <div>
        <p className="sticky top-0 z-10 bg-[#0b1c27] px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-500 light:bg-white">
          {title} ({entries.length})
        </p>
        <div className="space-y-1">
          {entries.map((entry) => (
            <button
              type="button"
              key={entry.id}
              onClick={() => choose(entry)}
              className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:bg-white/10 light:hover:bg-slate-100 ${
                String(entry.id) === String(value) ? 'bg-cyan-400/10 text-cyan-100 light:text-cyan-900' : ''
              }`}
            >
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${onlineGroup ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.6)]' : 'bg-slate-600'}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{entry.global_name || entry.username}</span>
                <span className="block truncate text-xs text-slate-500">
                  {onlineGroup
                    ? `Server-ID ${entry.source}${entry.jobLabel ? ` · ${entry.jobLabel}` : ''}`
                    : `Discord-ID ${entry.discord_id}`}
                </span>
              </span>
              {String(entry.id) === String(value) && <BadgeCheck size={18} className="shrink-0 text-cyan-300" />}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className="input flex min-h-[50px] items-center justify-between gap-3 text-left"
        onClick={() => open ? setOpen(false) : openList()}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={selected ? 'truncate' : 'text-slate-500'}>
          {selected ? `${selected.online ? '🟢' : '⚫'} ${selected.global_name || selected.username}` : 'Välj eller sök spelare'}
        </span>
        <Search size={18} className="shrink-0 text-slate-500" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+.5rem)] z-[60] overflow-hidden rounded-2xl border border-cyan-300/20 bg-[#0b1c27] p-2 shadow-2xl light:bg-white">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 light:border-slate-200 light:bg-slate-50">
            <Search size={17} className="shrink-0 text-slate-500" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setOpen(false);
                if (event.key === 'Enter' && filtered.length === 1) {
                  event.preventDefault();
                  choose(filtered[0]);
                }
              }}
              placeholder="Sök namn, Discord-ID eller server-ID..."
              className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"
              autoComplete="off"
            />
            {query && <button type="button" onClick={() => setQuery('')} className="text-slate-500 hover:text-white" aria-label="Rensa sökning"><X size={16} /></button>}
          </div>
          <div className="mt-2 max-h-[50vh] overflow-y-auto" role="listbox">
            {renderGroup('Anslutna', online, true)}
            {renderGroup('Frånkopplade', offline, false)}
            {!filtered.length && <p className="p-5 text-center text-sm text-slate-400">Ingen spelare matchar sökningen.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function StaffWarnings({ user }) {
  const [users, setUsers] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [bans, setBans] = useState([]);
  const [form, setForm] = useState({ userId: '', kind: 'warning', reason: '' });
  const [evidenceImages, setEvidenceImages] = useState([]);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const canManageEvidence = Boolean(user?.canManageTickets);
  const load = () => Promise.all([
    api('/api/staff/users'),
    api('/api/staff/warnings'),
    api('/api/staff/bans')
  ]).then(([userData, warningData, banData]) => {
    setUsers(userData.users || []);
    setWarnings(warningData.warnings || []);
    setBans(banData.bans || []);
  });
  useEffect(() => { load(); }, []);

  const addEvidenceImages = async (files) => {
    const selected = Array.from(files || []);
    if (evidenceImages.length + selected.length > 4) {
      setError('Du kan bifoga högst 4 bilder.');
      return;
    }
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    const invalid = selected.find((file) => !allowedTypes.includes(file.type) || file.size > 2 * 1024 * 1024);
    if (invalid) {
      setError('Bilder måste vara PNG, JPG eller WebP och mindre än 2 MB styck.');
      return;
    }
    const loaded = await Promise.all(selected.map((file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, dataUrl: reader.result });
      reader.onerror = () => reject(new Error('Bilden kunde inte läsas'));
      reader.readAsDataURL(file);
    })));
    setEvidenceImages((current) => [...current, ...loaded]);
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (!form.userId) {
      setError('Sök fram och välj en spelare först.');
      return;
    }
    setSaving(true);
    try {
      if (form.kind === 'ban') {
        const selected = users.find((entry) => String(entry.id) === String(form.userId));
        const name = selected?.global_name || selected?.username || 'spelaren';
        const confirmationToken = await confirmSensitiveAction(
          'discord-ban',
          form.userId,
          `Banna ${name} från Discord?\n\nAnledning: ${form.reason}`
        );
        if (!confirmationToken) return;
        await api('/api/staff/bans', {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            confirmationToken,
            evidenceImages: evidenceImages.map((image) => image.dataUrl)
          })
        });
      } else {
        await api('/api/staff/warnings', {
          method: 'POST',
          body: JSON.stringify({ ...form, evidenceImages: evidenceImages.map((image) => image.dataUrl) })
        });
      }
      setForm({ userId: '', kind: 'warning', reason: '' });
      setEvidenceImages([]);
      setFileInputKey((current) => current + 1);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (deletingId !== null) return;
    try {
      const confirmationToken = await confirmSensitiveAction(
        'delete-warning',
        id,
        'Ta bort denna varning/varningspoäng permanent?'
      );
      if (!confirmationToken) return;
      setDeletingId(id);
      await api(`/api/staff/warnings/${id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmationToken })
      });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-red-300">Moderation</p>
        <h1 className="mt-2 text-4xl font-black">Varningar & strikes</h1>
        <p className="mt-2 text-slate-400">Registrera och följ upp åtgärder mot spelare.</p>
      </div>

      <form onSubmit={submit} className="card space-y-4">
        <h2 className="text-2xl font-black">Ny åtgärd</h2>
        {error && <ErrorBox message={error} />}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="block">
            <span className="label">Spelare</span>
            <SearchablePlayerSelect
              users={users}
              value={form.userId}
              onChange={(userId) => {
                setForm({ ...form, userId });
                setError('');
              }}
            />
          </div>
          <label className="block">
            <span className="label">Typ</span>
            <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <option value="warning">Varning</option>
              <option value="strike">Varningspoäng</option>
              <option value="ban">Discord-ban</option>
            </select>
          </label>
        </div>
        <TextArea label="Anledning (minst 20 tecken)" value={form.reason} onChange={(reason) => setForm({ ...form, reason })} required minLength={20} />
        <p className={`text-right text-xs font-bold ${form.reason.trim().length >= 20 ? 'text-emerald-300' : 'text-slate-500'}`}>{form.reason.trim().length}/20 tecken</p>
        {canManageEvidence && (
          <div>
            <span className="label">Bildbevis (valfritt)</span>
            <input
              key={fileInputKey}
              className="input"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={(event) => addEvidenceImages(event.target.files)}
            />
            <p className="mt-2 text-xs text-slate-500">Upp till 4 bilder, högst 2 MB per bild. Du ser dina egna bilder; admin och högre ser samtliga.</p>
            {evidenceImages.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {evidenceImages.map((image, index) => (
                  <div key={`${image.name}-${index}`} className="relative overflow-hidden rounded-2xl border border-white/10 bg-black/20">
                    <img src={image.dataUrl} alt={image.name} className="aspect-video w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setEvidenceImages((current) => current.filter((_, imageIndex) => imageIndex !== index))}
                      className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"
                      aria-label={`Ta bort ${image.name}`}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <LoadingButton
          loading={saving}
          loadingText={form.kind === 'ban' ? 'Bannar spelaren...' : 'Sparar åtgärden...'}
          className="btn-primary"
        >
          <AlertTriangle size={18} /> Lägg till
        </LoadingButton>
      </form>

      <div className="grid gap-3">
        {warnings.map((warning) => (
          <div key={warning.id} className={`card ${warning.kind === 'strike' ? 'border-red-400/30 bg-red-500/5' : 'border-amber-400/20'}`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-black uppercase ${warning.kind === 'strike' ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-300'}`}>{warning.kind === 'strike' ? 'Strike' : 'Varning'}</span>
                  <span className="font-black">{warning.target_global_name || warning.target_username}</span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-slate-300 light:text-slate-700">{warning.reason}</p>
                <ModerationEvidence images={warning.evidence} />
                <p className="mt-3 text-xs text-slate-500">Av {warning.author_global_name || warning.author_username} · {formatDate(warning.created_at)}</p>
              </div>
              <LoadingButton
                loading={deletingId === warning.id}
                loadingText="Tar bort..."
                className="btn-soft shrink-0"
                disabled={deletingId !== null || saving}
                onClick={() => remove(warning.id)}
              >
                Ta bort
              </LoadingButton>
            </div>
          </div>
        ))}
        {warnings.length === 0 && <div className="card text-slate-400">Inga varningar eller strikes ännu.</div>}
      </div>

      <div>
        <div className="mb-3">
          <p className="text-xs font-black uppercase tracking-widest text-red-300">Permanent logg</p>
          <h2 className="mt-1 text-2xl font-black">Discord-bans</h2>
        </div>
        <div className="grid gap-3">
          {bans.map((ban) => (
            <div key={ban.id} className={`card ${ban.status === 'success' ? 'border-red-400/30 bg-red-500/5' : 'border-amber-400/30 bg-amber-500/5'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-black uppercase ${ban.status === 'success' ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-300'}`}>
                  {ban.status === 'success' ? 'Bannad' : 'Misslyckades'}
                </span>
                <span className="font-black">{ban.target_name}</span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-slate-300 light:text-slate-700">{ban.reason}</p>
              <ModerationEvidence images={ban.evidence} />
              <p className="mt-3 text-xs text-slate-500">
                Avstängd av {ban.author_global_name || ban.author_username} · {formatDate(ban.created_at)}
              </p>
              {ban.status === 'failed' && ban.error_message && (
                <p className="mt-2 text-xs text-amber-300 light:text-amber-700">Discord-fel: {ban.error_message}</p>
              )}
            </div>
          ))}
          {bans.length === 0 && <div className="card text-slate-400">Inga Discord-bans har loggats ännu.</div>}
        </div>
      </div>
    </div>
  );
}

function StaffNotes() {
  const emptyForm = { title: '', body: '', pinned: false };
  const [notes, setNotes] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/api/staff/notes').then((data) => setNotes(data.notes || []));
  useEffect(() => { load(); }, []);

  const reset = () => {
    setForm(emptyForm);
    setEditing(null);
    setError('');
  };
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await api(editing ? `/api/staff/notes/${editing}` : '/api/staff/notes', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(form)
      });
      reset();
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const edit = (note) => {
    setEditing(note.id);
    setForm({ title: note.title, body: note.body, pinned: Boolean(note.pinned) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const remove = async (id) => {
    const confirmationToken = await confirmSensitiveAction(
      'delete-staff-note',
      id,
      'Ta bort denna interna anteckning permanent?'
    );
    if (!confirmationToken) return;
    await api(`/api/staff/notes/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ confirmationToken })
    });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Endast personal och administration</p>
        <h1 className="mt-2 text-4xl font-black">Interna personalanteckningar</h1>
        <p className="mt-2 text-slate-400">Anteckningar som aldrig visas för vanliga spelare.</p>
      </div>

      <form onSubmit={submit} className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-black">{editing ? 'Redigera anteckning' : 'Ny anteckning'}</h2>
          {editing && <button type="button" className="btn-soft" onClick={reset}>Avbryt</button>}
        </div>
        {error && <ErrorBox message={error} />}
        <Field label="Titel" value={form.title} onChange={(title) => setForm({ ...form, title })} required />
        <TextArea label="Anteckning" value={form.body} onChange={(body) => setForm({ ...form, body })} required rows={6} />
        <label className="flex w-fit items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 font-bold light:bg-slate-50">
          <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
          Fäst högst upp
        </label>
        <button className="btn-primary"><StickyNote size={18} /> {editing ? 'Spara' : 'Skapa'}</button>
      </form>

      <div className="grid gap-3 lg:grid-cols-2">
        {notes.map((note) => (
          <div key={note.id} className={`card ${note.pinned ? 'border-blue-400/30 bg-blue-500/10' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                {note.pinned && <span className="rounded-full bg-blue-500/15 px-3 py-1 text-xs font-black text-blue-300">Fäst</span>}
                <h2 className="mt-3 text-xl font-black">{note.title}</h2>
                <p className="mt-2 whitespace-pre-wrap text-slate-300 light:text-slate-700">{note.body}</p>
                <p className="mt-3 text-xs text-slate-500">{note.global_name || note.username} · {formatDate(note.updated_at)}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="btn-soft" onClick={() => edit(note)}>Redigera</button>
                <button className="btn-soft" onClick={() => remove(note.id)}>Ta bort</button>
              </div>
            </div>
          </div>
        ))}
        {notes.length === 0 && <div className="card text-slate-400 lg:col-span-2">Inga interna anteckningar ännu.</div>}
      </div>
    </div>
  );
}

function ApplicationHistory() {
  const [query, setQuery] = useState('');
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      api(`/api/staff/application-history?q=${encodeURIComponent(query.trim())}`)
        .then((data) => setApplications(data.applications || []))
        .finally(() => setLoading(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);
  const totals = applications.reduce((map, application) => {
    map.set(application.user_id, (map.get(application.user_id) || 0) + 1);
    return map;
  }, new Map());
  const statusTone = {
    accepted: 'bg-emerald-500/15 text-emerald-300',
    denied: 'bg-red-500/15 text-red-300',
    pending: 'bg-amber-500/15 text-amber-300'
  };
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Personal</p>
        <h1 className="mt-2 text-4xl font-black">Ansökningshistorik</h1>
        <p className="mt-2 text-slate-400">Tidigare ansökningar, beslut, kommentarer och ansvarig granskare.</p>
      </div>
      <div className="card">
        <div className="flex items-center gap-3 rounded-2xl bg-white/5 px-4">
          <Search className="text-slate-500" size={20} />
          <input className="w-full bg-transparent py-4 outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Sök Discord-ID, spelare eller karaktär..." />
        </div>
      </div>
      {loading ? <LoadingCard /> : (
        <div className="space-y-3">
          {applications.map((application) => (
            <div className="card" key={application.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-black">{application.character_name}</h2>
                    <span className={`rounded-full px-3 py-1 text-xs font-black ${statusTone[application.status] || statusTone.pending}`}>
                      {statusLabels[application.status] || application.status}
                    </span>
                    {totals.get(application.user_id) > 1 && (
                      <span className="rounded-full bg-blue-500/15 px-3 py-1 text-xs font-black text-blue-300">
                        {totals.get(application.user_id)} ansökningar
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-blue-300">{application.global_name || application.username} · {application.discord_id}</p>
                </div>
                <p className="text-xs text-slate-500">{formatDate(application.created_at)}</p>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <Info title="Varför Legacy" value={application.why_join} compact />
                <Info title="Karaktärshistoria" value={application.character_story} compact />
                <Info title="Administratörsbeslut" value={application.admin_note || 'Ingen kommentar'} compact />
                <Info title="Granskad av" value={application.reviewer_global_name || application.reviewer_username || 'Inte granskad'} compact />
              </div>
              {application.reviewed_at && <p className="mt-3 text-xs text-slate-500">Beslut: {formatDate(application.reviewed_at)}</p>}
            </div>
          ))}
          {!applications.length && <div className="card text-slate-400">Ingen ansökningshistorik hittades.</div>}
        </div>
      )}
    </div>
  );
}

function AdminApplications() {
  const [apps, setApps] = useState([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [reviewingId, setReviewingId] = useState(null);
  const [reviewingStatus, setReviewingStatus] = useState('');
  const load = () => api('/api/admin/applications').then((data) => setApps(data.applications));
  useEffect(() => { load(); }, []);

  const review = async (id, status) => {
    if (reviewingId !== null) return;
    const adminNote = window.prompt('Admin kommentar (valfritt):') || '';
    setNotice('');
    setError('');
    setReviewingId(id);
    setReviewingStatus(status);
    try {
      const result = await api(`/api/admin/applications/${id}/review`, { method: 'POST', body: JSON.stringify({ status, adminNote }) });
      if (status === 'accepted') {
        setNotice(result.dmSent
          ? 'Ansökan godkänd, vitlisterollen tilldelad och Discord-DM skickat.'
          : `Ansökan och rollen godkändes, men DM kunde inte levereras: ${result.dmError || 'okänt fel'}`);
      } else {
        setNotice(result.dmSent
          ? 'Ansökan nekades, beslutet låstes och Discord-DM skickades.'
          : `Ansökan nekades och beslutet låstes, men DM kunde inte levereras: ${result.dmError || 'okänt fel'}`);
      }
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setReviewingId(null);
      setReviewingStatus('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Administration</p>
        <h1 className="mt-2 text-4xl font-black">Ansökningar</h1>
      </div>
      {error && <ErrorBox message={error} />}
      {notice && <div className="card border-emerald-400/30 bg-emerald-500/10 text-sm font-bold text-emerald-200">{notice}</div>}
      <div className="grid gap-4">
        {apps.map((app) => (
          <div className="card" key={app.id}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-bold text-blue-300">{app.global_name || app.username} • {statusLabels[app.status]}</p>
                <h2 className="mt-1 text-2xl font-black">{app.character_name}</h2>
                <div className="mt-4 grid gap-3 text-sm text-slate-300 light:text-slate-700 md:grid-cols-2">
                  <Info title="Erfarenhet" value={app.experience} compact />
                  <Info title="Varför Legacy" value={app.why_join} compact />
                  <Info title="Berättelse" value={app.character_story} compact />
                  <Info title="Regler" value={app.rules_answer} compact />
                </div>
              </div>
              <div className="flex gap-2">
                <button className="btn-soft" disabled={reviewingId !== null} onClick={() => review(app.id, 'denied')}>
                  {reviewingId === app.id && reviewingStatus === 'denied' ? 'Nekar...' : 'Neka'}
                </button>
                <LoadingButton
                  loading={reviewingId === app.id && reviewingStatus === 'accepted'}
                  loadingText="Uppdaterar Discord..."
                  className="btn-primary"
                  disabled={reviewingId !== null}
                  onClick={() => review(app.id, 'accepted')}
                >
                  <BadgeCheck size={18} /> Godkänn
                </LoadingButton>
              </div>
            </div>
          </div>
        ))}
        {apps.length === 0 && <div className="card text-slate-400">Inga ansökningar än.</div>}
      </div>
    </div>
  );
}

function AdminContent() {
  const [pages, setPages] = useState([]);
  const [active, setActive] = useState(null);
  const load = () => api('/api/admin/pages').then((data) => { setPages(data.pages); setActive((old) => old || data.pages[0]); });
  useEffect(() => { load(); }, []);

  const save = async () => {
    await api(`/api/admin/pages/${active.slug}`, { method: 'PUT', body: JSON.stringify(active) });
    load();
  };

  if (!active) return <LoadingCard />;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Administration</p>
        <h1 className="mt-2 text-4xl font-black">Innehåll</h1>
      </div>
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <div className="card space-y-2">
          {pages.map((page) => (
            <button key={page.slug} onClick={() => setActive(page)} className={`w-full rounded-2xl px-4 py-3 text-left font-bold ${active.slug === page.slug ? 'bg-blue-500 text-white' : 'bg-white/5 hover:bg-white/10 light:bg-slate-50 light:hover:bg-slate-100'}`}>{page.title}</button>
          ))}
        </div>
        <div className="card space-y-4">
          <Field label="Titel" value={active.title} onChange={(v) => setActive({ ...active, title: v })} />
          <TextArea label="HTML innehåll" value={active.content} onChange={(v) => setActive({ ...active, content: v })} rows={14} />
          <button className="btn-primary" onClick={save}>Spara</button>
        </div>
      </div>
    </div>
  );
}

function AdminAnnouncements() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ kind: 'update', title: '', body: '', image: '', isPublished: true });
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const load = () => api('/api/admin/announcements').then((data) => setItems(data.announcements));
  useEffect(() => { load(); }, []);

  const reset = () => {
    setForm({ kind: 'update', title: '', body: '', image: '', isPublished: true });
    setEditingId(null);
    setError('');
  };

  const selectImage = (file) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
      setError('Välj PNG, JPG eller WebP under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((current) => ({ ...current, image: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const result = await api(editingId ? `/api/admin/announcements/${editingId}` : '/api/admin/announcements', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(form)
      });
      reset();
      if (result.discord?.sent) {
        setNotice(`Publicerad på hemsidan och skickad till Discord-kanalen <#${result.discord.channelId}>.`);
      } else if (form.isPublished && !result.discord?.skipped) {
        setNotice(`Publicerad på hemsidan, men Discord kunde inte skicka: ${result.discord?.error || 'okänt fel'}`);
      } else {
        setNotice(editingId ? 'Ändringarna har sparats.' : 'Utkastet har sparats.');
      }
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const edit = (item) => {
    setEditingId(item.id);
    setForm({
      kind: item.kind || 'update',
      title: item.title,
      body: item.body,
      image: item.image_url || '',
      isPublished: Boolean(item.is_published)
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (id) => {
    if (deletingId !== null) return;
    setError('');
    try {
      const confirmationToken = await confirmSensitiveAction(
        'delete-announcement',
        id,
        'Ta bort denna uppdatering/annonsering permanent?'
      );
      if (!confirmationToken) return;
      setDeletingId(id);
      await api(`/api/admin/announcements/${id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmationToken })
      });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">Administration</p>
        <h1 className="mt-2 text-4xl font-black">Annonseringar</h1>
      </div>
      <form onSubmit={save} className="card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-black">{editingId ? 'Redigera uppdatering' : 'Ny uppdatering'}</h2>
          {editingId && <button type="button" className="btn-soft" onClick={reset} disabled={saving}>Avbryt</button>}
        </div>
        {error && <ErrorBox message={error} />}
        {notice && <div className="rounded-2xl border border-blue-400/25 bg-blue-500/10 p-4 text-sm text-blue-100">{notice}</div>}
        <label className="block">
          <span className="mb-2 block text-sm font-bold">Typ och Discord-kanal</span>
          <select className="input" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
            <option value="update">Uppdatering · #1318952518310694942</option>
            <option value="announcement">Annonsering · #1318951853693603860</option>
          </select>
        </label>
        <Field label="Titel" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
        <TextArea label="Text" value={form.body} onChange={(v) => setForm({ ...form, body: v })} />
        <Field label="Bildlänk (valfritt, HTTPS)" value={form.image.startsWith('data:') ? '' : form.image} onChange={(v) => setForm({ ...form, image: v })} />
        <label className="btn-soft w-fit cursor-pointer">
          <input type="file" className="hidden" accept="image/png,image/jpeg,image/webp" onChange={(event) => selectImage(event.target.files?.[0])} />
          Ladda upp bild
        </label>
        {form.image && (
          <div className="overflow-hidden rounded-xl border border-white/10">
            <PrivacyImage src={form.image} alt="Förhandsvisning" className="aspect-[16/7] w-full object-cover" />
            <button type="button" className="w-full border-t border-white/10 px-4 py-2 text-sm font-bold text-red-300" onClick={() => setForm({ ...form, image: '' })}>Ta bort bilden</button>
          </div>
        )}
        <label className="flex items-center gap-3 text-sm font-bold">
          <input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} />
          Publicerad
        </label>
        <button className="btn-primary" disabled={saving} aria-busy={saving}>
          {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
          {saving ? (editingId ? 'Sparar ändringar...' : 'Publicerar och skickar...') : (editingId ? 'Spara ändringar' : 'Publicera')}
        </button>
        {saving && <p className="text-sm text-slate-400" role="status">Vänta medan innehållet sparas och skickas till Discord.</p>}
      </form>
      <div className="grid gap-3">
        {items.map((item) => (
          <div className="card overflow-hidden p-0" key={item.id}>
            {item.image_url && <PrivacyImage src={item.image_url} alt="" className="aspect-[16/5] w-full object-cover" />}
            <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-widest text-blue-300">{item.kind === 'announcement' ? 'Annonsering' : 'Uppdatering'}</p>
              <h2 className="text-xl font-black">{item.title}</h2>
              <p className="mt-2 text-slate-400">{item.body}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button className="btn-soft" onClick={() => edit(item)} disabled={saving || deletingId !== null}>Redigera</button>
              <button className="btn-soft" onClick={() => remove(item.id)} disabled={saving || deletingId !== null}>
                {deletingId === item.id ? 'Tar bort...' : 'Ta bort'}
              </button>
            </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function QueuePage({ user }) {
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [inactiveSecondsLeft, setInactiveSecondsLeft] = useState(null);
  const queueRef = useRef(null);
  const lastHeartbeatRef = useRef(0);
  const lastActivityUiRef = useRef(0);

  const load = () => api('/api/queue/status')
    .then((data) => {
      queueRef.current = data.queue;
      setQueue(data.queue);
    })
    .catch((err) => setError(err.message));

  useEffect(() => {
    const leaveIfQueued = () => {
      if (!['waiting', 'ready'].includes(queueRef.current?.status)) return;
      navigator.sendBeacon('/api/queue/leave', new Blob(['{}'], { type: 'application/json' }));
      queueRef.current = { status: 'idle', position: null };
    };
    const handleVisibility = () => {
      if (!document.hidden) load();
    };

    const markActive = () => {
      const current = queueRef.current;
      if (document.hidden || !['waiting', 'ready'].includes(current?.status)) return;
      if (Date.now() - lastActivityUiRef.current < 1000) return;
      lastActivityUiRef.current = Date.now();
      const inactivitySeconds = Number(current.inactivitySeconds || 120);
      const inactivityExpiresAt = new Date(Date.now() + inactivitySeconds * 1000).toISOString();
      queueRef.current = { ...current, inactivityExpiresAt };
      setQueue(queueRef.current);
      setInactiveSecondsLeft(inactivitySeconds);
      if (Date.now() - lastHeartbeatRef.current < 5000) return;
      lastHeartbeatRef.current = Date.now();
      api('/api/queue/heartbeat', { method: 'POST' })
        .then((data) => {
          queueRef.current = data.queue;
          setQueue(data.queue);
        })
        .catch((err) => setError(err.message));
    };

    load();
    const timer = window.setInterval(() => {
      const expiresAt = queueRef.current?.inactivityExpiresAt;
      setInactiveSecondsLeft(expiresAt
        ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000))
        : null);
    }, 1000);
    const statusTimer = window.setInterval(() => {
      if (!document.hidden) load();
    }, 10_000);
    const activityEvents = ['mousemove', 'pointerdown', 'keydown', 'touchstart'];
    activityEvents.forEach((eventName) => window.addEventListener(eventName, markActive, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', leaveIfQueued);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(statusTimer);
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, markActive));
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', leaveIfQueued);
      leaveIfQueued();
    };
  }, []);

  if (!user.canAccessWhitelist) {
    return <AccessCard title="Vitlista krävs" text="Du måste vara vitlistad för att gå med i serverkön." />;
  }
  if (!queue) return <LoadingCard />;

  const join = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/queue/join', { method: 'POST' });
      queueRef.current = data.queue;
      setQueue(data.queue);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/api/queue/leave', { method: 'DELETE' });
      queueRef.current = { status: 'idle', position: null };
      setQueue(queueRef.current);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isWaiting = queue.status === 'waiting';
  const isReady = queue.status === 'ready';
  const isPlaying = queue.status === 'playing';
  const isReconnecting = queue.status === 'reconnecting';
  const showInactivityWarning = (isWaiting || isReady)
    && inactiveSecondsLeft !== null
    && inactiveSecondsLeft <= 30;
  const inactivityMinutes = Math.floor((inactiveSecondsLeft || 0) / 60);
  const inactivitySeconds = String((inactiveSecondsLeft || 0) % 60).padStart(2, '0');

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-300">FiveM</p>
        <h1 className="mt-2 text-4xl font-black">Serverkö</h1>
        <p className="mt-2 text-slate-400">Du måste gå genom portalen innan FiveM-servern släpper in dig.</p>
      </div>

      {error && <ErrorBox message={error} />}

      <div className={`card overflow-hidden ${isReady || isPlaying ? 'border-emerald-400/35 bg-emerald-500/10' : isReconnecting ? 'border-amber-400/35 bg-amber-500/10' : isWaiting ? 'border-blue-400/30 bg-blue-500/5' : ''}`}>
        <div className="flex flex-col items-center py-8 text-center">
          <div className={`grid h-20 w-20 place-items-center rounded-3xl ${isReady || isPlaying ? 'bg-emerald-500/15 text-emerald-300' : isReconnecting ? 'bg-amber-500/15 text-amber-300' : 'bg-blue-500/15 text-blue-300'}`}>
            {isReady || isPlaying ? <Server size={38} /> : <Clock3 size={38} />}
          </div>

          {(isWaiting || isReady) && inactiveSecondsLeft !== null && (
            <div className={`mt-5 rounded-2xl border px-5 py-3 ${showInactivityWarning ? 'animate-pulse border-amber-400/40 bg-amber-500/15 text-amber-200' : 'border-white/10 bg-black/10 text-slate-300'}`}>
              <div className="flex items-center justify-center gap-2 text-sm font-black">
                {showInactivityWarning && <AlertTriangle size={17} />}
                Köplatsen försvinner vid inaktivitet om {inactivityMinutes}:{inactivitySeconds}
              </div>
              {showInactivityWarning && (
                <p className="mt-1 text-xs font-semibold">Rör musen eller tryck på en tangent för att behålla platsen.</p>
              )}
            </div>
          )}

          {(isWaiting || isReady) && queue.hasStaffPriority && (
            <div className="mt-3 rounded-full bg-violet-500/15 px-4 py-2 text-xs font-black text-violet-300">
              Personalprioritet aktiv · {queue.onlineStaff}/{queue.staffPriorityBelow} personal ansluten
            </div>
          )}

          {queue.status === 'idle' && (
            <>
              <h2 className="mt-6 text-3xl font-black">Redo att köa?</h2>
              <p className="mt-2 max-w-md text-slate-400">När du går med hålls din plats aktiv så länge denna sida är öppen.</p>
              <button disabled={busy} className="btn-primary mt-6" onClick={join}><Clock3 size={18} /> Gå med i kön</button>
            </>
          )}

          {isWaiting && (
            <>
              <p className="mt-6 text-sm font-black uppercase tracking-widest text-blue-300">Din plats</p>
              <p className="mt-2 text-7xl font-black">{queue.position || '–'}</p>
              <p className="mt-3 text-slate-400">{queue.waiting || 0} spelare väntar. Sidan uppdateras automatiskt.</p>
              <button disabled={busy} className="btn-soft mt-6" onClick={leave}>Lämna kön</button>
            </>
          )}

          {isReady && (
            <>
              <h2 className="mt-6 text-3xl font-black text-emerald-300">Du kan ansluta nu</h2>
              <p className="mt-2 max-w-lg text-slate-300 light:text-slate-700">Starta FiveM medan denna plats är giltig. Servern verifierar automatiskt ditt Discord-konto.</p>
              {queue.connectUrl ? (
                <a className="btn-primary mt-6" href={queue.connectUrl}><LogIn size={18} /> Anslut till FiveM</a>
              ) : (
                <p className="mt-6 rounded-2xl bg-amber-500/10 px-4 py-3 text-sm font-bold text-amber-300 light:text-amber-700">
                  FIVEM_CONNECT_URL saknas i serverns .env.
                </p>
              )}
              <p className="mt-4 text-xs text-slate-500">Redo till {formatDate(queue.readyExpiresAt)}</p>
              <button disabled={busy} className="btn-soft mt-4" onClick={leave}>Avbryt</button>
            </>
          )}

          {isPlaying && (
            <>
              <h2 className="mt-6 text-3xl font-black text-emerald-300">Du är inne på servern</h2>
              <p className="mt-2 max-w-lg text-slate-300 light:text-slate-700">Kösystemet ser ditt Discord-konto ingame. Om du tappar anslutningen får du fem minuter att gå in igen.</p>
              <p className="mt-4 text-xs text-slate-500">Ingame sedan {formatDate(queue.inGameAt)}</p>
            </>
          )}

          {isReconnecting && (
            <>
              <h2 className="mt-6 text-3xl font-black text-amber-300">Återanslut inom 5 minuter</h2>
              <p className="mt-2 max-w-lg text-slate-300 light:text-slate-700">Du har lämnat servern men behåller din plats till {formatDate(queue.reconnectExpiresAt)}.</p>
              {queue.connectUrl && (
                <a className="btn-primary mt-6" href={queue.connectUrl}><LogIn size={18} /> Anslut igen</a>
              )}
              <p className="mt-4 text-xs text-slate-500">Efter tiden gått ut måste du köa igen.</p>
            </>
          )}

          {queue.status === 'admitted' && (
            <>
              <h2 className="mt-6 text-3xl font-black text-emerald-300">Anslutning godkänd</h2>
              <p className="mt-2 text-slate-400">FiveM-servern har använt din köplats.</p>
              <button disabled={busy} className="btn-soft mt-6" onClick={join}>Ställ dig i kö igen</button>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="text-xl font-black">Så fungerar det</h2>
        <ol className="mt-4 space-y-3 text-sm text-slate-400">
          <li><strong className="text-slate-200 light:text-slate-800">1.</strong> Gå med i kön och håll portalsidan öppen.</li>
          <li><strong className="text-slate-200 light:text-slate-800">2.</strong> Vänta tills statusen blir grön.</li>
          <li><strong className="text-slate-200 light:text-slate-800">3.</strong> Anslut till FiveM. Ditt Discord-ID verifieras automatiskt.</li>
        </ol>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, required }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" value={value || ''} required={required} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function TextArea({ label, value, onChange, required, minLength, rows = 5 }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <textarea className="input min-h-32 resize-y" rows={rows} value={value || ''} required={required} minLength={minLength} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function ErrorBox({ message }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-red-200 light:text-red-700">
      <AlertCircle size={18} />
      <p className="text-sm font-bold">{message}</p>
    </div>
  );
}

function LoadingButton({ loading = false, loadingText = 'Sparar...', disabled = false, children, ...props }) {
  return (
    <button {...props} disabled={disabled || loading} aria-busy={loading}>
      {loading && <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {loading ? loadingText : children}
    </button>
  );
}

function LoadingCard() {
  return <div className="card animate-pulse text-slate-400">Laddar...</div>;
}

function AccessCard({ title, text, action = null }) {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="card max-w-xl text-center">
        <Shield className="mx-auto mb-4 text-blue-300" size={40} />
        <h1 className="text-3xl font-black">{title}</h1>
        <p className="mt-3 text-slate-400">{text}</p>
        {action}
      </div>
    </div>
  );
}

function Info({ title, value, compact }) {
  return (
    <div className={compact ? '' : 'rounded-2xl bg-white/[0.05] p-4 light:bg-slate-50'}>
      <p className="text-xs font-black uppercase tracking-widest text-slate-500">{title}</p>
      <p className="mt-2 whitespace-pre-wrap leading-7 text-slate-300 light:text-slate-700">{value || '-'}</p>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <PortalErrorBoundary>
    <App />
  </PortalErrorBoundary>
);
