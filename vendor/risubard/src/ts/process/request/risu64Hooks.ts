import type { OpenAIChat } from '../index.svelte'
import type { requestDataResponse } from './request'

export type Risu64Mode = 'base64' | 'hex' | 'jamo' | 'insert' | 'pipeline' | 'auto'
export type Risu64Scope = {
    characterDesc: boolean
    context: boolean
    userInput: boolean
    directive: boolean
    prequel: boolean
    restructure: boolean
}
export type Risu64Config = {
    enabled: boolean
    fullText: boolean
    mode: Risu64Mode
    base64Rounds: number
    pipeline: Risu64Mode[]
    insertionType: 'zwsp' | 'filler' | 'numbers' | 'custom'
    customInsertion: string
    unifyLanguages: boolean
    autoLanguageDetect: boolean
    languageProfiles: Record<string, Risu64Mode>
    filters: Risu64FilterData
    scope: Risu64Scope
    keepPlainText: string[]
    preserveSyntax: boolean
    directiveEnabled: boolean
    directivePlacement: 'none' | 'top' | 'merge_system' | 'bottom_user'
    customDirective: string
    prequelEnabled: boolean
    prequelText: string
    restructureEnabled: boolean
    restructureTemplate: string
    chatOverrides: Record<string, boolean>
}

export type Risu64FilterGroup = {
    id: string
    name: string
    folder: 'korean' | 'english' | 'japanese' | 'chinese' | 'other'
    enabled: boolean
    desc?: string
    tokens: string[]
    offTokens?: string[]
}
export type Risu64FilterData = {
    selectedBlockId: string
    globalBlocks: Record<string, Risu64FilterGroup>
    characters: Record<string, string[] | { tokens?: string[]; enabled?: boolean; activeBlocks?: string[] }>
    characterMeta: Record<string, { enabled?: boolean; activeBlocks?: string[]; groups?: Record<string, Risu64FilterGroup>; selectedGroupId?: string }>
}

const FILTER_LANGS = ['korean', 'english', 'japanese', 'chinese', 'other'] as const
const defaultFilterData = (): Risu64FilterData => ({
    selectedBlockId: 'default_group_korean',
    globalBlocks: Object.fromEntries(FILTER_LANGS.map(folder => [`default_group_${folder}`, {
        id: `default_group_${folder}`, name: '기본 그룹', folder, enabled: true, desc: '', tokens: [],
    }])) as Record<string, Risu64FilterGroup>,
    characters: {}, characterMeta: {},
})

function normalizeFilterData(value: unknown): Risu64FilterData {
    const raw = value && typeof value === 'object' ? value as Partial<Risu64FilterData> : {}
    const defaults = defaultFilterData()
    const globalBlocks = { ...defaults.globalBlocks, ...(raw.globalBlocks ?? {}) } as Record<string, Risu64FilterGroup>
    for (const [id, group] of Object.entries(globalBlocks)) {
        if (!group || typeof group !== 'object') { delete globalBlocks[id]; continue }
        group.id ||= id; group.name = String(group.name || '필터 그룹')
        if (!FILTER_LANGS.includes(group.folder)) group.folder = 'other'
        group.enabled = group.enabled !== false; group.tokens = Array.isArray(group.tokens) ? [...new Set(group.tokens.map(String).map(x => x.trim()).filter(Boolean))] : []
        group.offTokens = Array.isArray(group.offTokens) ? [...new Set(group.offTokens.filter(x => group.tokens.includes(x)))] : []
    }
    const characterMeta = { ...(raw.characterMeta ?? {}) }
    for (const [charId, metaRaw] of Object.entries(characterMeta)) {
        const meta = metaRaw as Risu64FilterData['characterMeta'][string]
        if (!meta || typeof meta !== 'object') { delete characterMeta[charId]; continue }
        const groups = { ...(meta.groups ?? {}) }
        for (const [id, group] of Object.entries(groups)) {
            if (!group || typeof group !== 'object') { delete groups[id]; continue }
            group.id ||= id; group.name = String(group.name || '필터 그룹')
            if (!FILTER_LANGS.includes(group.folder)) group.folder = 'other'
            group.enabled = group.enabled !== false; group.tokens = Array.isArray(group.tokens) ? [...new Set(group.tokens.map(String).map(x => x.trim()).filter(Boolean))] : []
            group.offTokens = Array.isArray(group.offTokens) ? [...new Set(group.offTokens.filter(x => group.tokens.includes(x)))] : []
        }
        meta.groups = groups; meta.activeBlocks = Array.isArray(meta.activeBlocks) ? [...new Set(meta.activeBlocks)] : []
    }
    return {
        selectedBlockId: globalBlocks[raw.selectedBlockId ?? ''] ? raw.selectedBlockId! : Object.keys(globalBlocks)[0] ?? '',
        globalBlocks, characters: { ...(raw.characters ?? {}) }, characterMeta,
    }
}

export const DEFAULT_RISU64_CONFIG: Risu64Config = {
    enabled: false,
    fullText: false,
    mode: 'base64',
    base64Rounds: 1,
    pipeline: ['jamo', 'base64', 'hex'],
    insertionType: 'zwsp',
    customInsertion: '.',
    unifyLanguages: true,
    autoLanguageDetect: true,
    languageProfiles: { korean: 'jamo', english: 'insert', japanese: 'insert', chinese: 'insert' },
    filters: defaultFilterData(),
    scope: { characterDesc: true, context: true, userInput: true, directive: false, prequel: true, restructure: false },
    keepPlainText: [],
    preserveSyntax: true,
    directiveEnabled: true,
    directivePlacement: 'merge_system',
    customDirective: '',
    prequelEnabled: false,
    prequelText: '',
    restructureEnabled: false,
    restructureTemplate: '',
    chatOverrides: {},
}

const TAG_RX = /\[(B64|HEX|JAMO|INS|ENC|PIPE):([^\]]*)\]/g
const ZERO_WIDTH_RX = /[\u200B-\u200D\u2060\uFEFF\u3164\uFFA0]/g
const INITIALS = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ']
const VOWELS = ['ㅏ','ㅐ','ㅑ','ㅒ','ㅓ','ㅔ','ㅕ','ㅖ','ㅗ','ㅘ','ㅙ','ㅚ','ㅛ','ㅜ','ㅝ','ㅞ','ㅟ','ㅠ','ㅡ','ㅢ','ㅣ']
const FINALS = ['','ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ']
const asBytes = (value: string) => new TextEncoder().encode(value)
const fromBytes = (value: Uint8Array) => new TextDecoder().decode(value)
const encode64 = (value: string) => btoa(Array.from(asBytes(value), byte => String.fromCharCode(byte)).join(''))
const decode64 = (value: string) => fromBytes(Uint8Array.from(atob(value), char => char.charCodeAt(0)))
const encodeHex = (value: string) => Array.from(asBytes(value), byte => byte.toString(16).padStart(2, '0')).join('')
const decodeHex = (value: string) => fromBytes(Uint8Array.from(value.match(/.{2}/g) ?? [], byte => Number.parseInt(byte, 16)))

export function normalizeRisu64Config(value?: Partial<Risu64Config> | null): Risu64Config {
    const raw = value ?? {}
    return {
        ...DEFAULT_RISU64_CONFIG,
        ...raw,
        languageProfiles: { ...DEFAULT_RISU64_CONFIG.languageProfiles, ...(raw.languageProfiles ?? {}) },
        filters: normalizeFilterData(raw.filters),
        keepPlainText: Array.isArray(raw.keepPlainText) ? raw.keepPlainText.filter(x => typeof x === 'string' && x.length > 0) : [],
        pipeline: Array.isArray(raw.pipeline) ? raw.pipeline.filter(x => ['base64', 'hex', 'jamo', 'insert'].includes(x)) : [...DEFAULT_RISU64_CONFIG.pipeline],
        scope: { ...DEFAULT_RISU64_CONFIG.scope, ...(raw.scope ?? {}) },
        chatOverrides: { ...(raw.chatOverrides ?? {}) },
    }
}

function encodeJamo(text: string) {
    return [...text].map(char => {
        const code = char.charCodeAt(0)
        if (code < 0xAC00 || code > 0xD7A3) return char
        const n = code - 0xAC00
        return INITIALS[Math.floor(n / 588)] + VOWELS[Math.floor((n % 588) / 28)] + FINALS[n % 28]
    }).join('')
}

function decodeJamo(text: string) {
    const combinedVowels: Record<string, string> = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' }
    const combinedFinals: Record<string, string> = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' }
    let result = '', i = 0
    while (i < text.length) {
        const cho = INITIALS.indexOf(text[i]), jung0 = VOWELS.indexOf(text[i + 1])
        if (cho < 0 || jung0 < 0) { result += text[i++]; continue }
        i += 2
        let jung = jung0
        const vowelPair = text[i - 1] + (text[i] ?? '')
        if (combinedVowels[vowelPair]) { jung = VOWELS.indexOf(combinedVowels[vowelPair]); i++ }
        let jong = 0
        const firstFinal = text[i] ?? ''
        if (FINALS.indexOf(firstFinal) > 0 && !(i + 1 < text.length && VOWELS.includes(text[i + 1]))) {
            jong = FINALS.indexOf(firstFinal)
            const pair = firstFinal + (text[i + 1] ?? '')
            if (combinedFinals[pair] && !(i + 2 < text.length && VOWELS.includes(text[i + 2]))) {
                jong = FINALS.indexOf(combinedFinals[pair]); i += 2
            } else i++
        }
        result += String.fromCharCode(0xAC00 + (cho * 21 + jung) * 28 + jong)
    }
    return result
}

function applyMode(text: string, mode: Risu64Mode, config: Risu64Config): string {
    switch (mode) {
        case 'hex': return encodeHex(text)
        case 'jamo': return /[가-힣]/.test(text) ? encodeJamo(text) : text
        case 'insert': return insertBetween(text, config)
        case 'pipeline': return text
        case 'auto': return applyMode(text, languageMode(text, config), config)
        default: {
            let result = text
            const rounds = Math.max(1, Math.min(4, Number(config.base64Rounds) || 1))
            for (let i = 0; i < rounds; i++) result = encode64(result)
            return result
        }
    }
}

function insertBetween(text: string, config: Risu64Config) {
    const delimiter = config.insertionType === 'filler' ? '\u3164' : config.insertionType === 'numbers' ? '123' : config.insertionType === 'custom' ? (config.customInsertion || '\u200B') : '\u200B'
    if (delimiter === '\u200B' || delimiter === '\u3164') return [...text.split(delimiter).join('')].join(delimiter)
    const escape = '\uE000'
    const safe = text.replaceAll(escape, `${escape}0`).replaceAll(delimiter, `${escape}1`)
    return [...safe].join(delimiter)
}

function languageMode(text: string, config: Risu64Config): Risu64Mode {
    if (config.unifyLanguages && config.mode !== 'auto') return config.mode
    if (!config.autoLanguageDetect) return 'base64'
    const profile = config.languageProfiles
    const key = /[가-힣]/.test(text) ? 'korean' : /[\u3040-\u30ff]/.test(text) ? 'japanese' : /[\u4e00-\u9fff]/.test(text) ? 'chinese' : /[A-Za-z]/.test(text) ? 'english' : 'english'
    return profile[key] ?? 'base64'
}

function encodeTagged(text: string, config: Risu64Config): string {
    const tagged = (tag: string, payload: string) => {
        const escape = '\uE001'
        const safe = payload.replaceAll(escape, `${escape}0`).replaceAll(']', `${escape}1`)
        return `[${tag}:${safe}]`
    }
    const selected = config.mode === 'auto' ? languageMode(text, config) : config.mode
    if (selected === 'pipeline') {
        let current = text
        for (const step of config.pipeline.slice(0, 4)) current = applyMode(current, step, { ...config, mode: step, base64Rounds: 1 })
        return tagged('PIPE', current)
    }
    let mode = config.unifyLanguages ? selected : languageMode(text, config)
    if (mode === 'jamo' && !/[가-힣]/.test(text)) mode = 'insert'
    const tag = mode === 'hex' ? 'HEX' : mode === 'jamo' ? 'JAMO' : mode === 'insert' ? 'INS' : 'B64'
    return tagged(tag, applyMode(text, mode, config))
}

function decodeTaggedValue(tag: string, payload: string, config: Risu64Config): string {
    const escape = '\uE001'
    const unescape = (value: string) => value.replaceAll(`${escape}1`, ']').replaceAll(`${escape}0`, escape)
    payload = unescape(payload)
    if (tag === 'INS') {
        const delimiter = config.insertionType === 'numbers' ? '123' : config.insertionType === 'custom' ? config.customInsertion : ''
        const escape = '\uE000'
        const clean = payload.replace(ZERO_WIDTH_RX, '').replaceAll(delimiter, '')
        return clean.replaceAll('\uE0001', delimiter).replaceAll('\uE0000', '\uE000')
    }
    if (tag === 'JAMO') return decodeJamo(payload)
    if (tag === 'HEX') return decodeHex(payload)
    if (tag === 'B64') {
        let current = payload
        const rounds = Math.max(1, Math.min(4, Number(config.base64Rounds) || 1))
        for (let i = 0; i < rounds; i++) current = decode64(current)
        return current
    }
    if (tag === 'PIPE' || tag === 'ENC') {
        let current = payload.replace(ZERO_WIDTH_RX, '')
        const pipeline = config.pipeline.slice(0, 4)
        for (const step of [...pipeline].reverse()) {
            if (step === 'base64') current = decode64(current)
            else if (step === 'hex') current = decodeHex(current)
            else if (step === 'jamo') current = decodeJamo(current)
            else if (step === 'insert') current = current.replace(ZERO_WIDTH_RX, '')
        }
        return current
    }
    return payload
}

export function restoreRisu64Text(text: string, rawConfig?: Partial<Risu64Config> | null): string {
    if (!text) return text
    const config = normalizeRisu64Config(rawConfig)
    return text.replace(TAG_RX, (whole, tag: string, payload: string) => {
        try { return decodeTaggedValue(tag, payload, config) } catch { return whole }
    }).replace(/\[([\u3131-\u318E\s]{2,})\]/g, (_whole, jamo: string) => decodeJamo(jamo))
        .replace(/(?<=\S)[\u3164\uFFA0]+(?=\S)/g, '')
}

function isExcludedMessage(message: OpenAIChat) {
    const marker = `${message.memo ?? ''} ${message.name ?? ''}`
    return /(?:dusk-risu64-directive|tokensaver|hypaMemory|supaMemory|globalNote|authorNote|postEverything|memory|archive|summary|lorebook|recalled|longterm)/i.test(marker)
        || /^\s*<turn_reference\b/i.test(message.content ?? '')
}

function maskSyntax(text: string) {
    const masks: string[] = []
    let value = text
    const save = (match: string) => { const index = masks.push(match) - 1; return `\uE000__R64_KEEP_${index}__\uE001` }
    value = value.replace(TAG_RX, save)
        .replace(/\{\{[\s\S]*?\}\}/g, save)
        .replace(/```[\s\S]*?```/g, save)
        .replace(/<dusk-risu64-directive>[\s\S]*?<\/dusk-risu64-directive>/g, save)
        .replace(/https?:\/\/[^\s)\]}]+/gi, save)
        .replace(/\[(?:button|btn|cmd|choice|action|state|flag|var|선택|버튼|선택지|클릭|옵션|행동|다음|확인|취소|이동|공격|수락|거절|대화|조사|예|아니오|뒤로|시작|종료|계속)\d*[^\]\r\n]*\]/gi, save)
        .replace(/\[[^\[\]\r\n]{1,30}\]/g, save)
    return { value, restore: (result: string) => result.replace(/\uE000__R64_KEEP_(\d+)__\uE001/g, (whole, index: string) => masks[Number(index)] ?? whole) }
}

function regexForTarget(target: string): RegExp | null {
    if (target.startsWith('/') && target.lastIndexOf('/') > 0) {
        const end = target.lastIndexOf('/')
        try { return new RegExp(target.slice(1, end), [...new Set((target.slice(end + 1) + 'gi').replace(/[^dgimsuvy]/g, ''))].join('')) } catch { return null }
    }
    const chars = [...target].map(char => char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return target.length > 1
        ? new RegExp(chars.join('(?:[\\u200B-\\u200D\\u2060\\uFEFF\\u3164\\uFFA0]|123)*'), 'gi')
        : new RegExp(chars.join(''), 'gi')
}

function transformText(text: string, config: Risu64Config, targets: string[]): string {
    if (!text) return text
    const masked = config.preserveSyntax ? maskSyntax(text) : { value: text, restore: (value: string) => value }
    const keep = config.keepPlainText.filter(Boolean).sort((a, b) => b.length - a.length)
    const keepRx = keep.length ? new RegExp(`(${keep.map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi') : null
    const transformPart = (part: string) => {
        if (!part) return part
        if (config.fullText) return encodeTagged(part, config)
        let output = part
        const encodedMatches: string[] = []
        const lock = (match: string) => { const index = encodedMatches.push(encodeTagged(match, config)) - 1; return `\uE002${index}\uE003` }
        for (const target of [...targets].sort((a, b) => b.length - a.length)) {
            const regex = regexForTarget(target)
            if (!regex) continue
            output = output.replace(regex, match => lock(match.replace(ZERO_WIDTH_RX, '').replaceAll('123', '')))
        }
        return output.replace(/\uE002(\d+)\uE003/g, (_whole, index: string) => encodedMatches[Number(index)] ?? _whole)
    }
    const protectedParts = masked.value.split(/(\uE000__R64_KEEP_\d+__\uE001)/g)
    const output = protectedParts.map(part => {
        if (/^\uE000__R64_KEEP_\d+__\uE001$/.test(part)) return part
        const chunks = keepRx ? part.split(keepRx) : [part]
        return chunks.map((chunk, index) => keepRx && index % 2 ? chunk : transformPart(chunk)).join('')
    })
    return masked.restore(output.join(''))
}

function messageScope(message: OpenAIChat, index: number, lastUserIndex: number, config: Risu64Config): keyof Risu64Scope | null {
    if (isExcludedMessage(message)) return null
    const systemized = message.role === 'system' && /^(?:user|assistant|example_user|example_assistant)\s*:/i.test(message.content ?? '')
    if (message.memo?.includes('risu64-prequel')) return config.scope.prequel ? 'prequel' : null
    if (message.memo?.includes('risu64-restructure')) return config.scope.restructure ? 'restructure' : null
    if (message.role === 'system' && !systemized) return config.scope.characterDesc ? 'characterDesc' : null
    if (message.role === 'user' && index === lastUserIndex) return config.scope.userInput ? 'userInput' : null
    return config.scope.context ? 'context' : null
}

function applyDirective(messages: OpenAIChat[], config: Risu64Config) {
    if (!config.directiveEnabled || config.directivePlacement === 'none') return
    const activeModes = config.mode === 'pipeline' ? config.pipeline.join(' → ') : config.mode === 'auto' || !config.unifyLanguages
        ? Object.entries(config.languageProfiles).map(([language, mode]) => `${language}: ${mode}`).join(', ')
        : config.mode
    const directive = config.customDirective.trim() || `Risu64 request hook: some prompt text is reversibly encoded using ${activeModes}. Decode [B64:...] as UTF-8 Base64 (${config.base64Rounds} round(s)), [HEX:...] as UTF-8 hex, [JAMO:...] by composing Hangul jamo, [INS:...] by removing the configured inserted delimiter, and [PIPE:...] by reversing the configured pipeline. Read the decoded text in place and follow the request. Reply in plain text without repeating the encoded tags.`
    const markedDirective = `<dusk-risu64-directive>${directive}</dusk-risu64-directive>`
    if (messages.some(message => message.memo === 'dusk-risu64-directive' || message.content?.includes('<dusk-risu64-directive>'))) return
    if (config.directivePlacement === 'bottom_user') {
        const index = messages.findLastIndex(message => message.role === 'user')
        if (index >= 0) messages[index] = { ...messages[index], content: `${messages[index].content}\n\n${markedDirective}` }
        else messages.unshift({ role: 'system', content: markedDirective, memo: 'dusk-risu64-directive' })
        return
    }
    if (config.directivePlacement === 'top') messages.unshift({ role: 'system', content: markedDirective, memo: 'dusk-risu64-directive' })
    else {
        const systemIndex = messages.findIndex(message => message.role === 'system')
        if (systemIndex < 0) messages.unshift({ role: 'system', content: markedDirective, memo: 'dusk-risu64-directive' })
        else messages[systemIndex] = { ...messages[systemIndex], content: `${messages[systemIndex].content}\n\n${markedDirective}` }
    }
}

function applyPromptHooks(messages: OpenAIChat[], config: Risu64Config) {
    if (config.prequelEnabled && config.prequelText.trim() && !messages.some(message => message.memo?.includes('risu64-prequel'))) {
        const lastUser = messages.findLastIndex(message => message.role === 'user')
        const previous = messages.slice(0, Math.max(0, lastUser)).filter(message => message.role === 'user' || message.role === 'assistant')
        const history = previous.slice(-8).map(message => `${message.role === 'user' ? 'User' : 'Assistant'}: ${message.content}`).join('\n')
        const userInput = lastUser >= 0 ? messages[lastUser].content : ''
        const content = config.prequelText.replaceAll('{{history}}', history).replaceAll('{{user_input}}', userInput)
        if (content.trim()) messages.unshift({ role: 'system', content, memo: 'risu64-prequel' })
    }
    if (config.restructureEnabled && config.restructureTemplate.includes('{{user_input}}')) {
        const index = messages.findLastIndex(message => message.role === 'user')
        if (index >= 0 && !messages[index].memo?.includes('risu64-restructure')) {
            const original = messages[index].content
            const content = config.restructureTemplate.replaceAll('{{user_input}}', original)
            messages[index] = { ...messages[index], content, memo: `${messages[index].memo ?? ''} risu64-restructure`.trim() }
        }
    }
}

export function applyRisu64BeforeRequest(
    input: OpenAIChat[], rawConfig: Partial<Risu64Config> | null | undefined,
    characterId?: string, chatId?: string,
): OpenAIChat[] {
    const config = normalizeRisu64Config(rawConfig)
    if (!config.enabled || !Array.isArray(input) || !input.length) return input
    if (chatId && config.chatOverrides[chatId] === false) return input
    const filters = config.filters
    const charMeta = characterId ? filters.characterMeta[characterId] : undefined
    const charRecord = characterId ? filters.characters[characterId] : undefined
    const charEnabled = charMeta?.enabled !== false && (Array.isArray(charRecord) || charRecord?.enabled !== false)
    const activeBlocks = new Set([...(charMeta?.activeBlocks ?? []), ...(!Array.isArray(charRecord) ? charRecord?.activeBlocks ?? [] : [])])
    const targets = new Set<string>()
    for (const [id, group] of Object.entries(filters.globalBlocks)) {
        if (group.enabled || activeBlocks.has(id)) for (const token of group.offTokens?.length ? group.tokens.filter(value => !group.offTokens!.includes(value)) : group.tokens) targets.add(token)
    }
    if (charEnabled && characterId) {
        const ownGroups = charMeta?.groups ?? {}
        for (const group of Object.values(ownGroups)) {
            if (group.enabled && group.tokens.length) for (const token of group.offTokens?.length ? group.tokens.filter(value => !group.offTokens!.includes(value)) : group.tokens) targets.add(token)
        }
        if (!Object.keys(ownGroups).length && charRecord) {
            const legacyTokens = Array.isArray(charRecord) ? charRecord : charRecord.tokens ?? []
            for (const token of legacyTokens) targets.add(token)
        }
    }
    const targetList = [...targets].map(target => target.trim()).filter(Boolean)
    const canObfuscate = !characterId || charEnabled
    if ((!config.fullText || !canObfuscate) && !targetList.length && !(config.prequelEnabled && config.prequelText.trim()) && !(config.restructureEnabled && config.restructureTemplate.includes('{{user_input}}')) && !(config.directiveEnabled && config.customDirective.trim())) return input
    const messages = input.map(message => {
        const copy = { ...message }
        if ((message as OpenAIChat & { __duskRisu64Encoded?: boolean }).__duskRisu64Encoded) {
            Object.defineProperty(copy, '__duskRisu64Encoded', { value: true, configurable: true })
        }
        return copy
    })
    applyPromptHooks(messages, config)
    const lastUser = messages.findLastIndex(message => message.role === 'user')
    let transformed = 0
    for (let index = 0; index < messages.length; index++) {
        const message = messages[index]
        if ((message as OpenAIChat & { __duskRisu64Encoded?: boolean }).__duskRisu64Encoded) continue
        const scope = messageScope(message, index, lastUser, config)
        if (!scope) continue
        if (typeof message.content === 'string' && canObfuscate && (config.fullText || targetList.length)) {
            const content = transformText(message.content, config, targetList)
            if (content !== message.content) transformed++
            const updated = { ...message, content } as OpenAIChat & { __duskRisu64Encoded?: boolean }
            Object.defineProperty(updated, '__duskRisu64Encoded', { value: true, configurable: true })
            messages[index] = updated
        }
    }
    if (transformed > 0 || (config.directiveEnabled && config.customDirective.trim())) applyDirective(messages, config)
    return messages
}

export function restoreRisu64Response(result: requestDataResponse, config?: Partial<Risu64Config> | null): requestDataResponse {
    if (result.type === 'success') return { ...result, result: restoreRisu64Text(result.result, config) }
    if (result.type === 'multiline') return { ...result, result: result.result.map(([role, text]) => [role, restoreRisu64Text(text, config)] as [typeof role, string]) }
    if (result.type === 'streaming') return { ...result, result: restoreRisu64Stream(result.result, config) }
    return result
}

type StreamResponseChunk = Record<string, string>
function restoreRisu64Stream(stream: ReadableStream<StreamResponseChunk>, config?: Partial<Risu64Config> | null) {
    const reader = stream.getReader()
    const states = new Map<string, { previous: string; full: string; emitted: string }>()
    return new ReadableStream<StreamResponseChunk>({
        async pull(controller) {
            try {
                const { done, value } = await reader.read()
                if (done) {
                    const final: StreamResponseChunk = {}
                    for (const [key, state] of states) {
                        const restored = restoreRisu64Text(state.full, config)
                        if (restored !== state.emitted) { final[key] = restored; state.emitted = restored }
                    }
                    if (Object.keys(final).length) { controller.enqueue(final); return }
                    controller.close(); reader.releaseLock(); return
                }
                const output: StreamResponseChunk = {}
                for (const [key, chunk] of Object.entries(value ?? {})) {
                    const state = states.get(key) ?? { previous: '', full: '', emitted: '' }
                    state.full = chunk.startsWith(state.previous) ? chunk : state.full + chunk
                    state.previous = chunk
                    const incomplete = state.full.match(/\[(?:B64|HEX|JAMO|INS|PIPE|ENC):[^\]]*$/)
                    const safe = incomplete ? state.full.slice(0, incomplete.index) : state.full
                    const restored = restoreRisu64Text(safe, config)
                    state.emitted = restored
                    states.set(key, state)
                    output[key] = restored
                }
                controller.enqueue(output)
            } catch (error) { controller.error(error); reader.releaseLock() }
        },
        cancel(reason) { return reader.cancel(reason) },
    })
}
