"use strict";
/**
 * When a call has to go on to the owner (owner 2026-12-26: Elif talks to every
 * lead; they speak only to the people who insist). Used by the post-call webhook
 * (opens the owner's case) and by provider_outreach.ts (stops automated calls to
 * that usta). Pure: no I/O.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.linesWantOwner = linesWantOwner;
/** Elif's hand-off sentence (HANDOFF_SENTENCE) as it comes back in a transcript. */
const HANDOFF_SAID = /yetkili(miz|lerimiz)[^.?!]{0,40}arayaca/u;
/** The caller asking for a person. */
const ASKS_FOR_PERSON = [
    /yetkili(?!yim|\s*(servis|satıcı|bayi))\p{L}*[^.?!]{0,30}(görüş|konuş|bağla|aktar|arasın|arayın)/u,
    /(gerçek (bir )?(insan|kişi|biri)|(?<!\p{L})insan(la|a)?(?!\p{L})|canlı (destek|temsilci)|(?<!\p{L})(temsilci|müdür)\p{L}*)[^.?!]{0,30}(görüş|konuş|bağla|aktar|istiyorum|arasın)/u,
    /(robot|makine|yapay zek[aâ])\p{L}*[^.?!]{0,30}(konuşmak|görüşmek) istemiyor/u,
    /başka (biri|birisi)\p{L}*[^.?!]{0,20}(görüş|konuş)/u,
];
/**
 * Elif said the hand-off sentence, or (in case she did not) the caller asked
 * for a person at least twice. One request alone is left to Elif ("çok diretirse").
 */
function linesWantOwner(agentLines, userLines) {
    const lower = (line) => line.toLocaleLowerCase('tr-TR');
    if (agentLines.some((line) => HANDOFF_SAID.test(lower(line))))
        return true;
    return userLines.filter((line) => ASKS_FOR_PERSON.some((p) => p.test(lower(line)))).length >= 2;
}
