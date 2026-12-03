# 리스·포켓리스·리스바드 API 목록 (자동 생성)

`node tools/risu-api-list.mjs`로 다시 만든다. 기준: 리스 RisuAI@edcd687 2026-11-28 · 포켓 PocketRisu@b724545 2026-11-26 · 바드 RisuBard@57afc97 2026-11-12

표시: 이름만 있으면 세 앱 공통. `[리스·포켓]`처럼 붙어 있으면 그 앱에만 있다. **봇·모듈에 넣을 때는 공통만 쓴다** — 자세한 규칙은 RISU-COMPAT.md.
이름이 같아도 동작이 다를 수 있다(인자·그룹 채팅·채팅 문맥). 알려진 동작 차이는 RISU-COMPAT.md 3절.

## CBS 함수 {{이름}} (괄호 안은 별칭) — 175개, 차이 없음

`__` · `:else` · `?` · `//` · `#each (:each)` · `#escape` · `#if` · `#if_pure` · `#pure` · `#puredisplay` · `#when` · `abs` · `addvar` · `all` · `and` · `any` · `arrayassert (arrayassert)` · `arrayelement (arrayelement)` · `arraylength (arraylength)` · `arraypop (arraypop)` · `arraypush (arraypush)` · `arrayshift (arrayshift)` · `arraysplice (arraysplice)` · `asset` · `assetlist` · `audio` · `authornote (author_note)` · `average` · `axmodel` · `bc (ddecbc,doubledisplayescapedcurlybracketclose)` · `bg` · `bgm` · `bkspc` · `blank (none)` · `bo (ddecbo,doubledisplayescapedcurlybracketopen)` · `br (newline)` · `button` · `calc` · `capitalize` · `cbr (cnl,cnewline)` · `ceil` · `char (bot)` · `chardisplayasset` · `charhistory (charmessages,char_history)` · `chatindex (chat_index)` · `codeblock` · `comment` · `contains` · `crypt (crypto,caesar,encrypt,decrypt)` · `date (datetimeformat)` · `decbc (displayescapedcurlybracketclose)` · `decbo (displayescapedcurlybracketopen)` · `declare` · `description (chardesc)` · `dice` · `dictelement (dictelement,objectelement)` · `displayescapedanglebracketclose (deabc,>)` · `displayescapedanglebracketopen (deabo,<)` · `displayescapedbracketclose (debc,))` · `displayescapedbracketopen (debo,()` · `displayescapedcolon (dec,:)` · `displayescapedsemicolon (;)` · `element (ele)` · `emotion` · `emotionlist` · `endswith` · `equal` · `erase` · `exampledialogue (examplemessage,example_dialogue)` · `file` · `filter` · `firstmsgindex (firstmessageindex,first_msg_index)` · `fixnum (fixnum,fixnumber)` · `floor` · `fromhex` · `getglobalvar` · `getvar` · `globalnote (globalnote,systemnote,ujb)` · `greater` · `greaterequal (greater_equal)` · `hash` · `hiddenkey` · `history (messages)` · `idleduration (idle_duration)` · `image` · `img` · `inlay` · `inlayed` · `inlayeddata` · `iserror` · `isfirstmsg (isfirstmsg,isfirstmessage)` · `isodate` · `isotime` · `jb (jailbreak)` · `jbtoggled` · `join` · `lastmessage` · `lastmessageid (lastmessageindex)` · `length` · `less` · `lessequal (less_equal)` · `lorebook (worldinfo)` · `lower` · `mainprompt (systemprompt,main_prompt)` · `makearray (array,a,makearray)` · `makedict (dict,d,makedict,makeobject,object,o)` · `max` · `maxcontext` · `messagedate (message_date)` · `messageidleduration (message_idle_duration)` · `messagetime (message_time)` · `messageunixtimearray (message_unixtime_array)` · `metadata` · `min` · `model` · `moduleassetlist (module_assetlist)` · `moduleenabled (module_enabled)` · `not` · `notequal (not_equal)` · `objectassert (dictassert,object_assert)` · `or` · `path (raw)` · `persona (userpersona)` · `personality (charpersona)` · `pick` · `position` · `pow` · `prefillsupported (prefill_supported,prefill)` · `previouscharchat (previouscharchat,lastcharmessage)` · `previouschatlog (previous_chat_log)` · `previoususerchat (previoususerchat,lastusermessage)` · `randint` · `random` · `range` · `remaind` · `replace` · `return` · `reverse` · `risu` · `role` · `roll` · `rollp (rollpick)` · `round` · `ruby (furigana)` · `scenario` · `screenheight (screen_height)` · `screenwidth (screen_width)` · `setdefaultvar` · `settempvar` · `setvar` · `slot` · `source` · `split` · `spread` · `startswith` · `sum` · `tempvar (gettempvar)` · `tex (latex,katex)` · `time` · `tohex` · `tonumber` · `trigger_id (triggerid)` · `trim` · `u (unicodedecodefromhex)` · `ue (unicodeencodefromhex)` · `unicodedecode (unicode_decode)` · `unicodeencode (unicode_encode)` · `unixtime` · `upper` · `user` · `userhistory (usermessages,user_history)` · `video` · `video-img` · `xor (xorencrypt,xorencode,xore)` · `xordecrypt (xordecode,xord)`

## Lua 함수 (엔진이 넣는 것) — 55개, 차이 1개

`addChat` · `alertConfirm` · `alertError` · `alertInput` · `alertNormal` · `alertSelect` · `axLLMMain` · `cbs` · `cutChat` · `generateImage` · `getAuthorsNote` · `getBackgroundEmbedding` · `getCharacterFirstMessage` · `getCharacterImageMain` · `getCharacterLastMessage` · `getChatData` · `getChatLength` · `getChatMain` · `getChatRole` · `getChatVar` · `getDescription` · `getFullChatMain` · `getGlobalVar` · `getLoreBooksMain` · `getName` · `getPersonaDescription` · `getPersonaImageMain` · `getPersonaName` · `getRecentChatsMain` · `getTokens` · `getUserLastMessage` · `hash` · `insertChat` · `LLMMain` · `loadLoreBooksMain` · `logMain` · `reloadChat` · `reloadDisplay` · `removeChat` · `request` · `setBackgroundEmbedding` · `setCharacterFirstMessage` · `setChat` · `setChatRole` · `setChatVar` · `setChatVarChanged` · `setDescription` · `setFullChatMain` · `setGlobalVar [바드]` · `setName` · `similarity` · `simpleLLM` · `sleep` · `stopChat` · `upsertLocalLoreBook`

## Lua 함수 (래퍼가 넣는 것) — 18개, 차이 없음

`async` · `axLLM` · `callListenMain` · `checkresult` · `getCharacterImage` · `getChat` · `getFullChat` · `getLoreBooks` · `getPersonaImage` · `getRecentChats` · `getState` · `listenEdit` · `LLM` · `loadLoreBooks` · `log` · `setFullChat` · `setState` · `setStateChanged`

## Lua 콜백 (봇이 정의하면 불림) — 5개, 차이 없음

`onButtonClick` · `onFormSubmit` · `onInput` · `onOutput` · `onStart`

## Lua listenEdit 종류 — 4개, 차이 없음

`editDisplay` · `editInput` · `editOutput` · `editRequest`

## 트리거 시점 (type) — 6개, 차이 없음

`display` · `input` · `manual` · `output` · `request` · `start`

## 트리거 효과·조건 (V1·V2 블록) — 122개, 차이 없음

`chatindex` · `checkSimilarity` · `command` · `cutchat` · `exists` · `extractRegex` · `impersonate` · `modifychat` · `runAxLLM` · `runImgGen` · `runLLM` · `runtrigger` · `sendAIprompt` · `setvar` · `showAlert` · `stop` · `systemprompt` · `triggercode` · `triggerlua` · `v2BreakLoop` · `v2Calculate` · `v2CheckSimilarity` · `v2ClearDict` · `v2Command` · `v2Comment` · `v2ConcatString` · `v2ConsoleLog` · `v2CreateLorebook` · `v2CutChat` · `v2DeclareLocalVar` · `v2DeleteDictKey` · `v2DeleteLorebookByIndex` · `v2Else` · `v2EndIndent` · `v2ExtractRegex` · `v2GetAlertInput` · `v2GetAlertSelect` · `v2GetAllLorebooks` · `v2GetArrayVar` · `v2GetArrayVarLength` · `v2GetAuthorNote` · `v2GetCharacterDesc` · `v2GetCharAt` · `v2GetCharCount` · `v2GetDictKeys` · `v2GetDictSize` · `v2GetDictValues` · `v2GetDictVar` · `v2GetDisplayState` · `v2GetFirstMessage` · `v2GetIndexOfValueInArrayVar` · `v2GetLastCharMessage` · `v2GetLastMessage` · `v2GetLastUserMessage` · `v2GetLorebook` · `v2GetLorebookByIndex` · `v2GetLorebookByName` · `v2GetLorebookCount` · `v2GetLorebookCountNew` · `v2GetLorebookEntry` · `v2GetLorebookIndexViaName` · `v2GetMessageAtIndex` · `v2GetMessageCount` · `v2GetPersonaDesc` · `v2GetReplaceGlobalNote` · `v2GetRequestState` · `v2GetRequestStateLength` · `v2GetRequestStateRole` · `v2HasDictKey` · `v2Header` · `v2If` · `v2IfAdvanced` · `v2ImgGen` · `v2Impersonate` · `v2JoinArrayVar` · `v2Loop` · `v2LoopNTimes` · `v2MakeArrayVar` · `v2MakeDictVar` · `v2ModifyChat` · `v2ModifyLorebook` · `v2ModifyLorebookByIndex` · `v2PopArrayVar` · `v2PushArrayVar` · `v2QuickSearchChat` · `v2Random` · `v2RegexTest` · `v2RemoveIndexFromArrayVar` · `v2ReplaceString` · `v2RunLLM` · `v2RunTrigger` · `v2SendAIprompt` · `v2SetArrayVar` · `v2SetAuthorNote` · `v2SetCharacterDesc` · `v2SetCharAt` · `v2SetDictVar` · `v2SetDisplayState` · `v2SetLorebookActivation` · `v2SetLorebookAlwaysActive` · `v2SetPersonaDesc` · `v2SetReplaceGlobalNote` · `v2SetRequestState` · `v2SetRequestStateRole` · `v2SetVar` · `v2ShiftArrayVar` · `v2ShowAlert` · `v2SliceArrayVar` · `v2SpliceArrayVar` · `v2SplitString` · `v2StopPromptSending` · `v2StopTrigger` · `v2SystemPrompt` · `v2Tokenize` · `v2ToLowerCase` · `v2ToUpperCase` · `v2UnshiftArrayVar` · `v2UpdateChatAt` · `v2UpdateGUI` · `v2Wait` · `value` · `var`

## 정규식 시점 (type) — 4개, 차이 없음

`editdisplay` · `editinput` · `editoutput` · `editprocess`

## 정규식 플래그 <이름> — 6개, 차이 없음

`cbs` · `inject` · `move_bottom` · `move_top` · `no_end_nl` · `repeat_back`

## 로어북 데코레이터 @@이름 — 37개, 차이 1개

`activate` · `activate_only_after` · `activate_only_every` · `additional_keys` · `append` · `depth` · `disable_ui_prompt` · `dont_activate` · `dont_activate_after_match` · `end` · `exclude_keys` · `exclude_keys_all` · `ignore_on_max_context` · `inject_at` · `inject_lore` · `inject_prepend` · `inject_replace` · `instruct_depth` · `instruct_scan_depth` · `is_greeting` · `is_user_icon` · `keep_activate_after_match` · `match_full_word` · `match_partial_word` · `match_word_boundary [바드]` · `no_recursive_search` · `position` · `prepend` · `priority` · `probability` · `recursive` · `replace` · `reverse_depth` · `reverse_instruct_depth` · `role` · `scan_depth` · `unrecursive`

## 플러그인 v3 메서드 (Risuai.이름) — 132개, 차이 8개

`addClass` · `addEventListener` · `addPluginChannelListener` · `addProvider` · `addRisuChatListener` · `addRisuReplacer` · `addRisuScriptHandler` · `addTTSPostprocessor` · `addTTSPreprocessor` · `appendChild` · `at` · `changeColorScheme` · `changeTextTheme` · `checkCharOrder` · `clear` · `clientHeight` · `clientLeft` · `clientTop` · `clientWidth` · `cloneNode` · `createAnchorElement` · `createElement` · `createInlay [리스·포켓]` · `createMutationObserver` · `disconnect` · `focus` · `getAddedNodes` · `getArg` · `getArgument` · `getAttribute` · `getBoundingClientRect` · `getChar` · `getCharacter` · `getCharacterFromIndex` · `getChatFromIndex` · `getChildren` · `getClassName` · `getClientRects` · `getColorScheme` · `getContext [바드]` · `getCurrentCharacterIndex` · `getCurrentLorebookEntries` · `getDatabase` · `getDocuments [바드]` · `getElementById` · `getElementsByClassName` · `getFetchLogs` · `getInnerHTML` · `getItem` · `getLocalPluginStorage` · `getOuterHTML` · `getParent` · `getRemovedNodes [리스·포켓]` · `getRootDocument` · `getRuntimeInfo` · `getStyle` · `getStyleAttribute` · `getTarget` · `getTextTheme` · `getTranslationCache` · `getType` · `hasClass` · `hideContainer` · `innerText` · `key` · `keys` · `length` · `loadPlugins` · `log` · `matches` · `nativeFetch` · `nodeName` · `nodeType` · `observe` · `onUnload` · `parseRisuChat` · `postPluginChannelMessage` · `prepend` · `push` · `querySelector` · `querySelectorAll` · `readImage` · `readInlay` · `registerBodyIntercepter` · `registerButton` · `registerMCP` · `registerSetting` · `remove` · `removeChild` · `removeClass` · `removeEventListener` · `removeItem` · `removeRisuChatListener` · `removeRisuReplacer` · `removeRisuScriptHandler` · `replaceChild` · `replaceWith` · `requestPluginPermission` · `runLLMModel` · `saveAsset` · `saveDocument [바드]` · `saveSecretHeader` · `scrollIntoView` · `searchTranslationCache` · `sendChat` · `setArg` · `setArgument` · `setAttribute` · `setChar` · `setCharacter` · `setCharacterToIndex` · `setChatToIndex` · `setClassName` · `setColorScheme` · `setContextMode [바드]` · `setCustomTextTheme` · `setDatabase` · `setDatabaseLite` · `setGrade [바드]` · `setInnerHTML` · `setInnerText` · `setItem` · `setOuterHTML` · `setStyle` · `setStyleAttribute` · `setTextContent` · `showContainer` · `textContent` · `trashDocument [바드]` · `unregisterBodyIntercepter` · `unregisterMCP` · `unregisterUIPart`

## 플러그인 getDatabase 허용 키 — 24개, 차이 1개

`askRemoval [리스]` · `characterOrder` · `characters` · `colorSchemeName` · `customCSS` · `enabledModules` · `frequencyPenalty` · `guiHTML` · `lineHeight` · `maxContext` · `maxResponse` · `moduleIntergration` · `modules` · `personas` · `pluginCustomStorage` · `plugins` · `pluginV2` · `PresensePenalty` · `selectedPersona` · `seperateModels` · `seperateModelsForAxModels` · `temperature` · `textTheme` · `theme`

## 화면 HTML에 남는 risu- 속성 — 14개, 차이 5개

`risu-btn` · `risu-change-var-name [리스]` · `risu-change-var-value [리스]` · `risu-ctrl` · `risu-error` · `risu-form` · `risu-id` · `risu-inlay-image` · `risu-inlay-missing [포켓·바드]` · `risu-inlay-missing-subtitle [포켓·바드]` · `risu-inlay-missing-title [포켓·바드]` · `risu-mark` · `risu-style` · `risu-trigger`

## 봇(character) 필드 — 97개, 차이 12개

`additionalAssetManifest [포켓]` · `additionalAssets` · `additionalData` · `additionalText` · `alternateGreetings` · `backgroundCSS` · `backgroundHTML` · `bardLore [바드]` · `bardPainter [바드]` · `bias` · `ccAssets` · `chaId` · `characterVersion` · `chatFolders` · `chatPage` · `chats` · `coldstorage` · `coldStoragedChats` · `creation_date` · `creator` · `creatorNotes` · `customModuleToggle` · `customscript` · `defaultVariables` · `depth_prompt` · `desc` · `doNotChangeSeperateModels` · `emotionImages` · `escapeOutput` · `exampleMessage` · `extentions` · `firstMessage` · `firstMessageStudio [바드]` · `firstMsgIndex` · `fishSpeechConfig` · `globalLore` · `gptSoVitsConfig` · `group_only_greetings` · `hfTTS` · `hideChatIcon` · `image` · `imported` · `inlayViewScreen` · `largePortrait` · `lastInteraction` · `license` · `loreExt` · `lorePlus [리스]` · `loreSettings` · `lowLevelAccess` · `memoryPresetId [포켓]` · `modification_date` · `moduleNamespace` · `modules` · `naittsConfig` · `name` · `newGenData` · `nickname` · `notes` · `oaiTTSConfig` · `oaiVoice` · `onboarding` · `personality` · `personas [바드]` · `postHistoryInstructions` · `postHistoryInstructionsApplied [바드]` · `prebuiltAssetCommand` · `prebuiltAssetExclude` · `prebuiltAssetStyle` · `private` · `realmId` · `reloadKeys` · `removedQuotes` · `replaceGlobalNote` · `risuBardGallery [바드]` · `risuBardPinnedSettings [바드]` · `risuBardWikiGuide [바드]` · `scenario` · `scriptstate` · `sdData` · `source` · `supaMemory` · `systemPrompt` · `tags` · `translatorNote` · `trashTime` · `triggerscript` · `ttsMode` · `ttsReadOnlyQuoted` · `ttsSpeech` · `type` · `updateBase [바드]` · `utilityBot` · `viewScreen` · `virtualscript` · `vits` · `voicevoxConfig`

## 로어북 항목(loreBook) 필드 — 16개, 차이 1개

`activationPercent` · `alwaysActive` · `bookVersion` · `comment` · `content` · `enabled [바드]` · `extentions` · `folder` · `id` · `insertorder` · `key` · `loreCache` · `mode` · `secondkey` · `selective` · `useRegex`

## 정규식(customscript) 필드 — 6개, 차이 없음

`ableFlag` · `comment` · `flag` · `in` · `out` · `type`

## 페르소나(RisuPersona) 필드 — 9개, 차이 2개

`embeddedModule` · `folderId [포켓]` · `icon` · `id` · `largePortrait` · `name` · `note` · `personaPrompt` · `portraitPrompt [바드]`

## 모듈(RisuModule) 필드 — 21개, 차이 6개

`assetManifest [포켓]` · `assets` · `backgroundEmbedding` · `cjs` · `customModuleToggle` · `description` · `folderId [포켓]` · `hideIcon` · `icon` · `id` · `lorebook` · `lowLevelAccess` · `mcp` · `name` · `namespace` · `realmId [바드]` · `regex` · `trigger` · `updateBackupOf [바드]` · `updateBase [바드]` · `updateLineage [바드]`
