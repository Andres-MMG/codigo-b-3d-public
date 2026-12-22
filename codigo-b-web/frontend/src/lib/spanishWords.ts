import { normalizeLabel } from './discovery.ts'

// Each entry is a Spanish label followed by optional multilingual token aliases.
// No topic-specific ordering: Gemma scores the entire vocabulary for each query.
const vocabulary = `
salud:health enfermedad:disease:sickness:illness virus infección:infection pandemia:pandemic
epidemia:epidemic vacuna:vaccine:vaccines vacunación:vaccination inmunidad:immunity
hospital clínica:clinic médico:doctor:physician medicina:medicine:medical enfermera:nurse
OMS:WHO UCI:ICU PCR ADN:DNA ARN:RNA pulmón:lung:lungs oxígeno:oxygen
neumonía:pneumonia brote:outbreak
paciente:patient síntomas:symptoms fiebre:fever tos:cough dolor:pain gripe:flu
mascarillas:masks:mask prevención:prevention protección:protection contagio:spread:transmission
guantes:gloves higiene:hygiene aislamiento:isolation cuarentena:quarantine:lockdown
distancia:distance:distancing seguridad:safety:security emergencia:emergency
prueba:test:testing tratamiento:treatment cura:cure sangre:blood cuerpo:body célula:cell
laboratorio:lab investigación:research riesgo:risk crisis muerte:death fallecidos:deaths
vida:life población:population:populace humano:human cáncer:cancer
mundo:world:global país:country nación:nation frontera:border ciudad:city capital
china india japón:japan rusia:russia españa:spain italia:italy francia:france
alemania:germany reino:kingdom unidos:united estados:states EEUU:USA chile perú:peru
argentina méxico:mexico colombia brasil:brazil israel irán:iran egipto:egypt
ucrania:ukraine palestina:palestine roma:rome jerusalén:jerusalem hawái:hawaii
washington londres:london parís:paris madrid santiago dallas
europa:europe asia áfrica:africa américa:america norte:north sur:south oeste:west este:east
presidente:president gobierno:government líder:leader política:politics:political
elecciones:election:voting poder:power estado:state ministro:minister partido:party
presidencia:presidency campaña:campaign público:public sociedad:society
democracia:democracy libertad:freedom revolución:revolution paz:peace acuerdo:agreement
guerra:war:warfare mundial:worldwide militar:military ejército:army soldado:soldier
defensa:defense ataque:attack invasión:invasion batalla:battle arma:weapon:weapons
bomba:bomb misil:missile nuclear enemigo:enemy victoria:victory derrota:defeat
conflicto:conflict violencia:violence terror crimen:crime asesinato:murder:assassination
disparo:shot:shooting asesino:killer víctima:victim policía:police justicia:justice
juicio:trial ley:law prisión:prison causa:cause secreto:secret plan orden:order
dinero:money moneda:currency:coin bitcoin criptomoneda:crypto:cryptocurrency
bloques:blockchain:block cadena:chain minería:mining digital red:network
precio:price mercado:market valor:value banco:bank inversión:investment:investing
dólar:dollar euro yuan oro:gold plata:silver bolsa:stock cambio:exchange:change
economía:economy:economic comercio:trade inflación:inflation deuda:debt compra:buy
venta:sale empresa:company:business trabajo:work:job riqueza:wealth pobreza:poverty
hambre:hunger alimentos:food energía:energy petróleo:oil gas producción:production
ciencia:science tecnología:technology inteligencia:intelligence artificial máquina:machine
datos:data modelo:model robot internet código:code sistema:system futuro:future
historia:history pasado:past presente:present tiempo:time año:year día:day noche:night
fecha:date hora:hour mes:month semana:week siglo:century calendario:calendar número:number
inicio:start origen:origin final destino:destiny viaje:travel:journey camino:road:path
cielo:sky:heaven tierra:earth:land sol:sun:solar luna:moon luz:light sombra:shadow
estrella:star espacio:space planeta:planet universo:universe extraterrestre:alien
fuego:fire agua:water aire:air viento:wind mar:sea océano:ocean río:river lluvia:rain
nieve:snow montaña:mountain campo:field bosque:forest árbol:tree flor:flower
naturaleza:nature animal león:lion perro:dog gato:cat caballo:horse ave:bird pez:fish
clima:climate:weather calor:heat frío:cold tormenta:storm inundación:flood sequía:drought
terremoto:earthquake:sismo tsunami volcán:volcano desastre:disaster destrucción:destruction
barco:ship puerto:port:harbor avión:plane:aircraft vuelo:flight tren:train auto:car
dios:god:lord jesús:jesus cristo:christ biblia:bible:scripture torá:torah hebreo:hebrew
iglesia:church templo:temple religión:religion espíritu:spirit alma:soul ángel:angel
profeta:prophet profecía:prophecy oración:prayer verdad:truth gracia:grace cruz:cross
santo:holy:sacred salvación:salvation creación:creation pecado:sin milagro:miracle
rey:king reina:queen corona:crown pueblo:people libro:book palabra:word escritura:writing
texto:text nombre:name señal:sign mensaje:message antiguo:ancient pacto:covenant
amor:love corazón:heart esperanza:hope familia:family madre:mother padre:father
hijo:son hija:daughter hermano:brother niño:child mujer:woman hombre:man bebé:baby
nacimiento:birth matrimonio:marriage casa:home:house amigo:friend miedo:fear alegría:joy
sueño:dream mente:mind memoria:memory pensamiento:thought conocimiento:knowledge
educación:education escuela:school universidad:university arte:art música:music canción:song
deporte:sport:sports fútbol:football:soccer juego:game equipo:team jugador:player gol:goal
`.trim().split(/\s+/).map(entry => entry.split(':'))

export function rankSpanish(scores: Float32Array, encode: (token: string) => number[], topic: string) {
  const ranked = new Map<string, number>()
  const query = normalizeLabel(topic)
  for (const aliases of vocabulary) {
    const word = aliases[0].toUpperCase()
    if (aliases.some(alias => normalizeLabel(alias) === query)) continue
    for (const alias of aliases) {
      for (const token of [alias, alias[0].toUpperCase() + alias.slice(1)]) {
        const ids = encode(' ' + token)
        // A partial token would give unrelated words the same score.
        if (ids.length !== 1) continue
        const score = scores[ids[0]]
        if (Number.isFinite(score) && score > (ranked.get(word) ?? -Infinity)) ranked.set(word, score)
      }
    }
  }
  return [...ranked].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([word]) => word)
}
