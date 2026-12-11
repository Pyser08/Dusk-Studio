import { Buffer } from 'buffer';
(globalThis as any).Buffer ??= Buffer;
import { DBState, selectedCharID, alertStore } from 'src/ts/stores.svelte';
import { setDatabase, getDatabase, defaultSdDataFunc } from 'src/ts/storage/database.svelte';
import { risuChatParser, ParseMarkdown } from 'src/ts/parser/parser.svelte';
import { processScript, processScriptFull } from 'src/ts/process/scripts';
import { loadLoreBookV3Prompt } from 'src/ts/process/lorebook.svelte';
import { getModules, getModuleToggles, getModuleLorebooks, getModuleTriggers, getModuleRegexScripts, readModule, exportModuleLegacy } from 'src/ts/process/modules';
import { runTrigger } from 'src/ts/process/triggers';
import { runLuaEditTrigger, runScripted, runLuaButtonTrigger } from 'src/ts/process/scriptings';
import { sendChat, previewFormated } from 'src/ts/process/index.svelte';
import { endGeneration, chatGenKey, registerAbort } from 'src/ts/process/generationState';
import { requestChatData, requestChatDataMain } from 'src/ts/process/request/request';
import { parseToggleSyntax } from 'src/ts/util';
import { getChatVar, setChatVar, getGlobalChatVar } from 'src/ts/parser/chatVar.svelte';
import { createBlankChar } from 'src/ts/characters';
import { importCharacterProcess, exportCharacterCard } from 'src/ts/characterCards';
import { get } from 'svelte/store';
import { saveAsset, readImage, getFileSrc, downloadFile, VirtualWriter, checkCharOrder } from 'src/ts/globalApi.svelte';
import { bodyIntercepterStore } from 'src/ts/stores.svelte';
import { LLMFormat } from 'src/ts/model/modellist';
import { v4 } from 'uuid';
import { characterUpdateDialog, chooseCharacterUpdate } from 'src/ts/characterUpdateFlow.svelte';
import { checkImportRecovery, retryImportRollback, importSession, cancelImport } from 'src/ts/importSession';
import { changeLanguage } from 'src/lang';
import { exportUserPersona } from 'src/ts/persona';
import { PngChunk } from 'src/ts/pngChunk';
import { reencodeImage } from 'src/ts/process/files/inlays';
import { saveImage } from 'src/ts/storage/database.svelte';
import { AppendableBuffer } from 'src/ts/globalApi.svelte';

// 리스 페르소나 PNG(persona 청크) → { name, personaPrompt, note, icon }. 페르소나 파일이 아니면 null
async function readPersonaPng(data: Uint8Array) {
  let decoded: string | undefined;
  for await (const chunk of PngChunk.readGenerator(data)) { if (chunk && !(chunk instanceof AppendableBuffer) && chunk.key === 'persona') { decoded = chunk.value; break; } }
  if (!decoded) return null;
  const card = JSON.parse(Buffer.from(decoded, 'base64').toString('utf-8'));
  if (!card?.name || !card?.personaPrompt) return null;
  return { name: card.name, personaPrompt: card.personaPrompt, note: card.note, icon: await saveImage(await reencodeImage(data)), id: v4() };
}
// 리스바드 전용 장기기억(NARRATIVE)은 봇 제작·시험에 쓰지 않고 RisuAI에도 없으므로 원본 스위치로 끈다
localStorage.setItem('risubard.experimentalNarrativeContext', 'false');
// 엔진 알림(가져오기 진행·오류 등)을 한국어로 — 기본은 영어라 'Finish the current installation…'처럼 떴다
changeLanguage('ko');
(globalThis as any).duskEngine = { endGeneration, chatGenKey, registerAbort, DBState, selectedCharID, alertStore, get, setDatabase, getDatabase, risuChatParser, processScript, processScriptFull, loadLoreBookV3Prompt, getModules, getModuleToggles, getModuleLorebooks, getModuleTriggers, getModuleRegexScripts, readModule, runTrigger, runLuaEditTrigger, runScripted, sendChat, requestChatData, requestChatDataMain, parseToggleSyntax, getChatVar, setChatVar, getGlobalChatVar, createBlankChar, importCharacterProcess, exportCharacterCard, ParseMarkdown, runLuaButtonTrigger, exportModuleLegacy, saveAsset, readImage, getFileSrc, downloadFile, VirtualWriter, checkCharOrder, checkImportRecovery, retryImportRollback, importSession, cancelImport, exportUserPersona, readPersonaPng, characterUpdateDialog, chooseCharacterUpdate, bodyIntercepterStore, LLMFormat, v4, previewFormated: () => previewFormated, snap: (x: any) => JSON.parse(JSON.stringify(x ?? null)) };
