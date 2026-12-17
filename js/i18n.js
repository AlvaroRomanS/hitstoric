// Interface translations (English / Spanish). This is only the language of the screens,
// not of the songs. The host picks it, and every player's screen follows the host.

const STORAGE_KEY = 'needledrop.lang';

export const UI_LANGUAGES = {
  es: { name: 'Español' },
  en: { name: 'English' },
};

const STRINGS = {
  en: {
    'app.name': 'Hitstoric', // the game's name changes with the language
    // Home
    'home.kicker': 'The party game of hits through the decades',
    'home.tagline': 'Hear a hit and slot it into your timeline. Was it before or after the others?',
    'home.host': 'Host a game',
    'home.hostHint': 'The host screen plays the music. Open it on the device connected to your speaker.',
    'home.codePlaceholder': 'Room code',
    'home.join': 'Join',
    'lang.label': 'Language',

    // Shared
    'common.room': 'Room',
    'common.players': 'Players',
    'common.you': '(you)',
    'common.offline': '(offline)',
    'common.lockedIn': 'locked in',
    'common.gameOver': 'Game over',
    'common.wins': '{names} wins!',
    'common.winPlural': '{names} win!',
    'common.and': ' & ',
    'common.timelineOf': "{name}'s timeline",
    'common.songsCount': '{n} songs',
    'song.mystery': 'Mystery song',
    'slot.only': 'Place it here',
    'slot.before': 'Before {year}',
    'slot.after': 'After {year}',
    'slot.same': 'Also {year}',
    'slot.between': 'Between {a} and {b}',
    'mode.turns': 'Take turns',
    'mode.turns.blurb': 'Each player gets their own song, one at a time.',
    'mode.together': 'All at once',
    'mode.together.blurb': 'Everyone places the same song in their own timeline.',
    'mode.guess': 'Guess the year',
    'mode.guess.blurb': 'Everyone guesses the release year. 10 points for the exact year, 1 less for each year off.',
    'host.howToWin': 'How to win',
    'guessWin.points': 'First to a score',
    'guessWin.points.blurb': 'The first player to reach the target score wins.',
    'guessWin.songs': 'Set number of songs',
    'guessWin.songs.blurb': 'After that many songs, the highest score wins.',
    'host.pointsUnit': 'points',
    'host.songsUnit': 'songs',
    'host.songOf': 'Song {n} of {total}',
    'host.guessResult': '{name}: {guess} · {off} · +{points}',
    'host.nobodyGuessed': 'Nobody guessed this one.',
    'common.spotOn': 'spot on',
    'common.yearOff': '1 year off',
    'common.yearsOff': '{n} years off',
    'player.lobbyGuessPoints': 'Mode: {mode} · first to {n} points',
    'player.lobbyGuessSongs': 'Mode: {mode} · {n} songs',
    'player.guessListen': 'Listen, then pick the year it came out.',
    'player.guessPrompt': 'What year is it from?',
    'player.yourGuess': 'Your guess',
    'player.spotOn': 'Spot on! +{points} points',
    'player.offPoints': '{off} · +{points} points',
    'player.noPoints': '{off} · no points',
    'player.youDidntGuess': "You didn't guess this one.",
    'player.guessesTitle': "Everyone's guesses",
    'player.guessDown': 'Earlier',
    'player.guessUp': 'Later',
    'songLang.en': 'English',
    'songLang.es': 'Spanish',

    // Host
    'host.title': 'Host',
    'host.loadingSongs': 'Loading songs…',
    'host.openingRoom': 'Opening room…',
    'host.joinRoom': 'Join the room',
    'host.copy': 'Copy',
    'host.copied': 'Invite link copied',
    'host.localWarning': 'This page is open as "localhost", so phones can\'t use this link. Open the host page with this computer\'s network address instead (see README).',
    'host.playingToo': 'Playing too? Join on your phone. This screen plays the music, so connect it to a speaker.',
    'host.waitingPlayers': 'Waiting for players to join…',
    'host.mode': 'Mode',
    'host.genres': 'Genres',
    'host.songLanguages': 'Song languages',
    'host.mix': 'Language mix',
    'host.mixValue': '{es}% Spanish · {en}% English',
    'host.songsSelected': '{n} songs selected',
    'host.songsSelectedSplit': '{n} songs selected ({es} Spanish, {en} English)',
    'host.cardsToWin': 'Cards to win',
    'host.start': 'Start game',
    'host.fromStart': '↺ From the start',
    'host.cardTag': 'Card',
    'host.artistTag': 'Artist',
    'host.songTag': 'Song',
    'host.roundSummary': 'Round summary',
    'host.nameBonus': 'Name the song',
    'host.selectAll': 'All',
    'host.selectNone': 'None',
    'host.nameBonusOn': 'Bonus for naming the artist and song',
    'host.nameBonusBlurb': 'Players can also type the artist and the song name. In Guess the year each one right is worth +5 points; in the other modes it earns a vinyl, and vinyls break ties.',
    'player.nameIt': 'Feeling confident? Name the artist and song',
    'player.artist': 'Artist',
    'player.songTitle': 'Song',
    'player.optional': 'Optional',
    'common.stars': 'Vinyls for naming songs',
    'host.songOn': 'Song plays on',
    'songOn.host': 'The host screen',
    'songOn.host.blurb': 'Everyone listens on the speaker connected to this screen.',
    'songOn.player': "The phone of the player whose turn it is",
    'songOn.player.blurb': 'Only their phone plays the song; the host screen stays quiet.',
    'host.playingOnPhone': "Playing on {name}'s phone",
    'host.revealNow': 'Reveal now',
    'host.skip': 'Skip this song',
    'host.next': 'Next song',
    'host.autoNext': 'Next song',
    'host.autoNextOn': 'Go on automatically',
    'host.autoNextBlurb': 'Once everyone has placed the song and it has been revealed, the next one starts after a short wait.',
    'host.autoNextLess': 'Shorter wait',
    'host.autoNextMore': 'Longer wait',
    'host.seconds': 'seconds',
    'host.showWinner': 'Show the winner',
    'host.endGame': 'End game',
    'host.endConfirm': 'Click again to end',
    'host.noPreview': 'Songs with no preview found',
    'host.backToLobby': 'Back to lobby',
    'host.errorTitle': 'Something went wrong',
    'host.tryAgain': 'Try again',
    'host.needPlayer': 'Wait for at least one player to join.',
    'host.notEnoughSongs': 'Not enough songs in the selected genres and languages.',
    'host.outOfSongs': 'Out of songs!',
    'host.tapToPlay': 'Tap the record to start the music.',
    'host.picking': 'Picking a song…',
    'host.round': 'Round {n}',
    'host.roundPlacing': 'Round {n} · <strong>{name}</strong> is placing the song',
    'host.roundLocked': 'Round {n} · {locked} of {total} locked in',
    'host.nobodyPlaced': 'Nobody placed this one.',
    'net.unreachable': 'Could not reach the connection servers. Check your internet connection.',
    'net.noFreeCode': 'Could not find a free room code. Try again.',

    // Player
    'player.title': 'Play',
    'player.joinTitle': 'Join a game',
    'player.roomCode': 'Room code',
    'player.yourName': 'Your name',
    'player.namePlaceholder': 'Name',
    'player.join': 'Join',
    'player.connecting': 'Connecting to room {code}…',
    'player.cancel': 'Cancel',
    'player.youreIn': "You're in!",
    'player.lobbyMode': 'Mode: {mode} · {n} cards to win',
    'player.waitingHost': 'Waiting for the host to start the game…',
    'player.lockIn': 'Lock in',
    'player.scores': 'Scores',
    'player.newGameHint': 'The host can start a new game from the lobby.',
    'player.reconnecting': 'Reconnecting…',
    'player.notFound': "Room {code} wasn't found. Check the code, and that the host page is still open.",
    'player.closed': 'Room {code} has closed. If the host started a new room, join it with the new code.',
    'player.nameTaken': 'The name "{name}" is already taken. Pick another one.',
    'player.nextSong': 'Next song coming up…',
    'player.theyDidntPlace': "{name} didn't place this one.",
    'player.youDidntPlace': "You didn't place this one.",
    'player.theyCorrect': '{name}: correct!',
    'player.theyWrong': '{name}: wrong, card discarded',
    'player.youCorrect': 'Correct! The card is yours.',
    'player.youWrong': 'Wrong, the card is discarded.',
    'player.theyPlacing': '<strong>{name}</strong> is placing the song…',
    'player.theyLocked': '<strong>{name}</strong> is placing the song (locked in)',
    'player.listen': 'Listen, then drag the mystery song to where it belongs.',
    'player.happy': 'Happy with it? Lock it in.',
    'player.waitingReveal': 'Locked in! Waiting for the reveal…',
    'player.yourTimeline': 'Your timeline',
    'player.yourTimelineCount': 'Your timeline · {n}/{target}',
    'player.tapGap': 'Your timeline · drag the mystery song',
    'player.moveEarlier': 'Move earlier',
    'host.years': 'Release years',
    'host.yearsFrom': 'Earliest year',
    'host.yearsTo': 'Latest year',
    'player.moveLater': 'Move later',
    'player.youWin': 'You win!',
  },

  es: {
    'app.name': 'Hitstorico',
    // Home
    'home.kicker': 'El juego de los éxitos de todas las décadas',
    'home.tagline': 'Escucha un éxito y colócalo en tu línea temporal. ¿Salió antes o después que los demás?',
    'home.host': 'Crear partida',
    'home.hostHint': 'La pantalla del anfitrión reproduce la música. Ábrela en el dispositivo conectado al altavoz.',
    'home.codePlaceholder': 'Código de sala',
    'home.join': 'Unirse',
    'lang.label': 'Idioma',

    // Shared
    'common.room': 'Sala',
    'common.players': 'Jugadores',
    'common.you': '(tú)',
    'common.offline': '(desconectado)',
    'common.lockedIn': 'confirmado',
    'common.gameOver': 'Fin de la partida',
    'common.wins': '¡Gana {names}!',
    'common.winPlural': '¡Ganan {names}!',
    'common.and': ' y ',
    'common.timelineOf': 'Línea temporal de {name}',
    'common.songsCount': '{n} canciones',
    'song.mystery': 'Canción misteriosa',
    'slot.only': 'Colócala aquí',
    'slot.before': 'Antes de {year}',
    'slot.after': 'Después de {year}',
    'slot.same': 'También {year}',
    'slot.between': 'Entre {a} y {b}',
    'mode.turns': 'Por turnos',
    'mode.turns.blurb': 'Cada jugador recibe su propia canción, de uno en uno.',
    'mode.together': 'Todos a la vez',
    'mode.together.blurb': 'Todos colocan la misma canción en su propia línea temporal.',
    'mode.guess': 'Adivina el año',
    'mode.guess.blurb': 'Todos adivinan el año de lanzamiento. 10 puntos por el año exacto y 1 menos por cada año de diferencia.',
    'host.howToWin': 'Cómo se gana',
    'guessWin.points': 'Primero en llegar a una puntuación',
    'guessWin.points.blurb': 'Gana el primero que alcance la puntuación.',
    'guessWin.songs': 'Número fijo de canciones',
    'guessWin.songs.blurb': 'Tras esas canciones, gana la puntuación más alta.',
    'host.pointsUnit': 'puntos',
    'host.songsUnit': 'canciones',
    'host.songOf': 'Canción {n} de {total}',
    'host.guessResult': '{name}: {guess} · {off} · +{points}',
    'host.nobodyGuessed': 'Nadie ha respondido a esta.',
    'common.spotOn': 'exacto',
    'common.yearOff': '1 año de diferencia',
    'common.yearsOff': '{n} años de diferencia',
    'player.lobbyGuessPoints': 'Modo: {mode} · gana quien llegue a {n} puntos',
    'player.lobbyGuessSongs': 'Modo: {mode} · {n} canciones',
    'player.guessListen': 'Escucha y elige el año en que salió.',
    'player.guessPrompt': '¿De qué año es?',
    'player.yourGuess': 'Tu respuesta',
    'player.spotOn': '¡Exacto! +{points} puntos',
    'player.offPoints': '{off} · +{points} puntos',
    'player.noPoints': '{off} · sin puntos',
    'player.youDidntGuess': 'No has respondido a esta.',
    'player.guessesTitle': 'Respuestas de todos',
    'player.guessDown': 'Antes',
    'player.guessUp': 'Después',
    'songLang.en': 'Inglés',
    'songLang.es': 'Español',

    // Host
    'host.title': 'Anfitrión',
    'host.loadingSongs': 'Cargando canciones…',
    'host.openingRoom': 'Abriendo sala…',
    'host.joinRoom': 'Únete a la sala',
    'host.copy': 'Copiar',
    'host.copied': 'Enlace de invitación copiado',
    'host.localWarning': 'Esta página está abierta como "localhost", así que los móviles no pueden usar este enlace. Abre la página del anfitrión con la dirección de red de este ordenador (ver README).',
    'host.playingToo': '¿También juegas? Únete desde tu móvil. Esta pantalla reproduce la música, así que conéctala a un altavoz.',
    'host.waitingPlayers': 'Esperando a que se unan jugadores…',
    'host.mode': 'Modo',
    'host.genres': 'Géneros',
    'host.songLanguages': 'Idioma de las canciones',
    'host.mix': 'Mezcla de idiomas',
    'host.mixValue': '{es}% español · {en}% inglés',
    'host.songsSelected': '{n} canciones seleccionadas',
    'host.songsSelectedSplit': '{n} canciones seleccionadas ({es} en español, {en} en inglés)',
    'host.cardsToWin': 'Cartas para ganar',
    'host.start': 'Empezar partida',
    'host.fromStart': '↺ Desde el principio',
    'host.cardTag': 'Carta',
    'host.artistTag': 'Artista',
    'host.songTag': 'Canción',
    'host.roundSummary': 'Resumen de la ronda',
    'host.nameBonus': 'Nombra la canción',
    'host.selectAll': 'Todos',
    'host.selectNone': 'Ninguno',
    'host.nameBonusOn': 'Bonus por acertar artista y canción',
    'host.nameBonusBlurb': 'Los jugadores pueden escribir también el artista y el nombre de la canción. En Adivina el año cada acierto vale +5 puntos; en los otros modos gana un vinilo, y los vinilos deshacen empates.',
    'player.nameIt': '¿Te ves seguro? Di el artista y la canción',
    'player.artist': 'Artista',
    'player.songTitle': 'Canción',
    'player.optional': 'Opcional',
    'common.stars': 'Vinilos por nombrar canciones',
    'host.songOn': 'La canción suena en',
    'songOn.host': 'La pantalla del anfitrión',
    'songOn.host.blurb': 'Todos escuchan por el altavoz conectado a esta pantalla.',
    'songOn.player': 'El móvil del jugador al que le toca',
    'songOn.player.blurb': 'La canción solo suena en su móvil; la pantalla del anfitrión no suena.',
    'host.playingOnPhone': 'Suena en el móvil de {name}',
    'host.revealNow': 'Revelar ya',
    'host.skip': 'Saltar canción',
    'host.next': 'Siguiente canción',
    'host.autoNext': 'Siguiente canción',
    'host.autoNextOn': 'Pasar automáticamente',
    'host.autoNextBlurb': 'Cuando todos hayan colocado la canción y se haya revelado, la siguiente empieza tras una breve espera.',
    'host.autoNextLess': 'Espera más corta',
    'host.autoNextMore': 'Espera más larga',
    'host.seconds': 'segundos',
    'host.showWinner': 'Ver ganador',
    'host.endGame': 'Terminar partida',
    'host.endConfirm': 'Pulsa otra vez para terminar',
    'host.noPreview': 'Canciones sin fragmento disponible',
    'host.backToLobby': 'Volver a la sala',
    'host.errorTitle': 'Algo ha fallado',
    'host.tryAgain': 'Reintentar',
    'host.needPlayer': 'Espera a que se una al menos un jugador.',
    'host.notEnoughSongs': 'No hay suficientes canciones en los géneros e idiomas elegidos.',
    'host.outOfSongs': '¡No quedan canciones!',
    'host.tapToPlay': 'Pulsa el disco para que empiece la música.',
    'host.picking': 'Eligiendo canción…',
    'host.round': 'Ronda {n}',
    'host.roundPlacing': 'Ronda {n} · <strong>{name}</strong> está colocando la canción',
    'host.roundLocked': 'Ronda {n} · {locked} de {total} han confirmado',
    'host.nobodyPlaced': 'Nadie ha colocado esta.',
    'net.unreachable': 'No se pudo conectar con los servidores. Comprueba tu conexión a internet.',
    'net.noFreeCode': 'No se encontró un código de sala libre. Inténtalo de nuevo.',

    // Player
    'player.title': 'Jugar',
    'player.joinTitle': 'Unirse a una partida',
    'player.roomCode': 'Código de sala',
    'player.yourName': 'Tu nombre',
    'player.namePlaceholder': 'Nombre',
    'player.join': 'Unirse',
    'player.connecting': 'Conectando con la sala {code}…',
    'player.cancel': 'Cancelar',
    'player.youreIn': '¡Ya estás dentro!',
    'player.lobbyMode': 'Modo: {mode} · {n} cartas para ganar',
    'player.waitingHost': 'Esperando a que el anfitrión empiece la partida…',
    'player.lockIn': 'Confirmar',
    'player.scores': 'Puntuaciones',
    'player.newGameHint': 'El anfitrión puede empezar otra partida desde la sala.',
    'player.reconnecting': 'Reconectando…',
    'player.notFound': 'No se encontró la sala {code}. Comprueba el código y que la página del anfitrión siga abierta.',
    'player.closed': 'La sala {code} se ha cerrado. Si el anfitrión ha abierto otra, únete con el nuevo código.',
    'player.nameTaken': 'El nombre "{name}" ya está cogido. Elige otro.',
    'player.nextSong': 'Ya viene la siguiente canción…',
    'player.theyDidntPlace': '{name} no ha colocado esta.',
    'player.youDidntPlace': 'No has colocado esta.',
    'player.theyCorrect': '{name}: ¡acierto!',
    'player.theyWrong': '{name}: fallo, carta descartada',
    'player.youCorrect': '¡Acierto! La carta es tuya.',
    'player.youWrong': 'Fallo, la carta se descarta.',
    'player.theyPlacing': '<strong>{name}</strong> está colocando la canción…',
    'player.theyLocked': '<strong>{name}</strong> está colocando la canción (confirmado)',
    'player.listen': 'Escucha y arrastra la canción misteriosa a su sitio.',
    'player.happy': '¿Seguro? Confírmalo.',
    'player.waitingReveal': '¡Confirmado! Esperando a que se revele…',
    'player.yourTimeline': 'Tu línea temporal',
    'player.yourTimelineCount': 'Tu línea temporal · {n}/{target}',
    'player.tapGap': 'Tu línea temporal · arrastra la canción misteriosa',
    'player.moveEarlier': 'Mover antes',
    'host.years': 'Años de lanzamiento',
    'host.yearsFrom': 'Año más antiguo',
    'host.yearsTo': 'Año más reciente',
    'player.moveLater': 'Mover después',
    'player.youWin': '¡Has ganado!',
  },
};

function initialLanguage() {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (UI_LANGUAGES[fromUrl]) return fromUrl;
  const saved = localStorage.getItem(STORAGE_KEY);
  if (UI_LANGUAGES[saved]) return saved;
  return (navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'en';
}

let current = initialLanguage();
const listeners = [];

export function getLang() {
  return current;
}

// Changes the interface language. `persist` remembers it on this device (used by the host's choice).
export function setLang(lang, { persist = true } = {}) {
  if (!UI_LANGUAGES[lang]) return;
  if (persist) localStorage.setItem(STORAGE_KEY, lang);
  if (lang === current) return;
  current = lang;
  applyTranslations();
  listeners.forEach((fn) => fn(lang));
}

export function onLangChange(fn) {
  listeners.push(fn);
}

// "spot on" / "1 year off" / "3 years off", for Guess the year results.
export function offText(diff) {
  if (diff === 0) return t('common.spotOn');
  return t(diff === 1 ? 'common.yearOff' : 'common.yearsOff', { n: diff });
}

// t('host.round', { n: 3 }) → "Round 3". Parameters are inserted as given (escape them if needed).
export function t(key, params = {}) {
  const text = STRINGS[current][key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (params[name] ?? `{${name}}`));
}

// Fills in elements marked with data-i18n (text), data-i18n-placeholder and data-i18n-title (page title).
export function applyTranslations(root = document) {
  document.documentElement.lang = current;
  root.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  const titleKey = document.body?.dataset.i18nTitle;
  document.title = titleKey ? `${t('app.name')} · ${t(titleKey)}` : t('app.name');
  document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.langChoice === current));
  });
}

// ---------- Flag language picker ----------

const FLAGS = {
  es: `<svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/></svg>`,
  en: `<svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <clipPath id="uk-s"><path d="M0,0 v30 h60 v-30 z"/></clipPath>
    <clipPath id="uk-t"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/></clipPath>
    <g clip-path="url(#uk-s)">
      <path d="M0,0 v30 h60 v-30 z" fill="#012169"/>
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/>
      <path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#uk-t)" stroke="#C8102E" stroke-width="4"/>
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/>
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6"/>
    </g></svg>`,
};

export function flagSvg(lang) {
  return FLAGS[lang] || '';
}

// Renders flag buttons into `container`. Clicking one switches (and remembers) the language.
export function mountLanguagePicker(container) {
  if (!container) return;
  container.classList.add('lang-picker');
  container.setAttribute('role', 'group');
  container.innerHTML = Object.entries(UI_LANGUAGES)
    .map(
      ([code, { name }]) =>
        `<button type="button" class="flag-btn" data-lang-choice="${code}" title="${name}" aria-label="${name}" aria-pressed="${code === current}">${FLAGS[code]}</button>`
    )
    .join('');
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lang-choice]');
    if (btn) setLang(btn.dataset.langChoice);
  });
}
