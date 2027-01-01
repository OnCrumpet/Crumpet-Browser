// The site's own player buttons that Crumpet Browser's controls press for
// the person, told by what they are called. In the twelve languages of
// Crumpet Browser's own screens, since a site is asked for in the person's
// language. Like the words for "full screen" (player.ts), they are the
// agent's; the English ones were seen on players (2027-01-01).
import { deepQueryAll } from './spatial/deep';

const PRESSABLE = 'button, [role="button"], a[aria-label], a[title]';

/** What a button is called, on one line. */
export const nameOf = (el: Element): string =>
  (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim().replace(/\s+/g, ' ');

const SUBTITLES =
  /subtitle|closed caption|\bcaptions?\b|^cc$|untertitel|sous-titre|subtítulo|sottotitol|legenda|субтитр|字幕|자막|ترجم|उपशीर्षक|सबटाइटल/i;
const NONE =
  /unavailable|not available|nicht verfügbar|non disponible|indisponible|no disponible|non disponibil|indisponíve|недоступн/i;

const NEXT =
  /^(play |go to )?next( (video|episode)\b.*| ?\(.*| ?\|.*)?$|^nächste[rs]? (video|folge|episode)|^(vidéo|épisode) suivante?|^(vídeo|video|episodio|capítulo) siguiente|^siguiente (vídeo|video|episodio|capítulo)|^(video|episodio) successivo|^prossimo (video|episodio)|^próximo (vídeo|episódio|episodio)|^(vídeo|episódio) (seguinte|próximo)|^следующ(ее|ая|ий) (видео|серия|эпизод)|^下一(个|個)?(视频|影片|集)|^次の(動画|エピソード)|^다음 ?(동영상|영상|화|회|에피소드)|^(الفيديو|الحلقة) التالي|^(अगला|अगली) (वीडियो|एपिसोड)/i;

/** In English what begins so, as players add a key or the title; elsewhere the word alone, since "list", "speed" and the like follow it without a space. */
const PLAY =
  /^(play|pause|resume)\b|^(video )?(abspielen|wiedergeben|wiedergabe|pausieren|anhalten|lecture|lire|mettre en pause|reprendre|reproducir|pausar|pausa|riproduci|metti in pausa|reproduzir|воспроизвести|пауза|приостановить|播放|暂停|暫停|再生|一時停止|재생|일시 ?중지|일시 ?정지|चलाए[ंँ]|रोकें|تشغيل|إيقاف مؤقت)( (la |il |o |das |el )?(vidéo|vídeo|video|видео|الفيديو))?( ?\(.*\))?$/i;
const NOT_PLAY = /next|previous|speed|rate|list|episode|trailer|from|\ball\b/i;

const SKIP =
  /^skip\b|überspringen|^(passer|ignorer)\b|^(saltar|omitir)\b|^salta\b|^pular\b|^пропустить|^跳过|^跳過|スキップ|건너뛰기|^تخط|छोड़ें/i;
/** A skip through the video ("Skip back 10 seconds"), which the bar has buttons of its own for, or one that cannot be pressed yet ("Skip in 5"). */
const NOT_SKIP =
  /\b(back|backward|backwards|ahead|forward|forwards|navigation|content|menu|zurück|vor|arrière|avant|atrás|adelante|indietro|avanti|trás|frente)\b|назад|вперёд|вперед|\d ?(s|sec|secs|seconds?|sek|сек|秒|초)(?!\p{L})|\bin \d/iu;

const usable = (el: Element): boolean =>
  !el.matches(':disabled, [aria-disabled="true"], [hidden]') &&
  (el.ownerDocument.defaultView?.getComputedStyle(el).display ?? '') !== 'none';

const named = (within: Element, good: (name: string) => boolean): HTMLElement | null => {
  for (const el of deepQueryAll(within, PRESSABLE)) {
    const name = nameOf(el);
    if (name.length > 0 && name.length <= 80 && good(name) && usable(el)) return el as HTMLElement;
  }
  return null;
};

export const isSubtitlesName = (name: string): boolean => SUBTITLES.test(name) && !NONE.test(name);
export const isPlayName = (name: string): boolean => PLAY.test(name) && !NOT_PLAY.test(name);
export const isNextName = (name: string): boolean => NEXT.test(name);
export const isSkipName = (name: string): boolean => name.length <= 40 && SKIP.test(name) && !NOT_SKIP.test(name);

/** The button that opens the site's subtitles, or switches them; hidden with the site's controls or not. */
export const subtitlesButton = (player: Element): HTMLElement | null => named(player, isSubtitlesName);
/** The button that plays and pauses. */
export const playButton = (player: Element): HTMLElement | null => named(player, isPlayName);
/** The button that goes to the next video. */
export const nextButton = (player: Element): HTMLElement | null => named(player, isNextName);
