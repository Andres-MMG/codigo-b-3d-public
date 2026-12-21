"""Independent seed terms, not a reverse translation table or complete dictionaries."""

# Pairs describe the vocabulary to try. A hit in one language does not imply
# that its counterpart occurred in another.
PAIRS = """
casa house
hogar home
hogar household
hogar homeland
dinero money
plata silver
oro gold
metal metal
cobre copper
bronce bronze
moneda coin
moneda currency
billete banknote
dólar dollar
euro euro
peso peso
banco bank
pago payment
pagar pay
precio price
valor value
riqueza wealth
rico rich
pobre poor
dinero cash
dinero funds
comercio trade
economía economy
deuda debt
saldo balance
venta sale
compra purchase
cambio exchange
mercado market
acción stock
ahorro savings
futuro future
riesgo risk
tesoro treasure
regalo gift
libro book
carta letter
palabra word
letra letter
nombre name
mensaje message
código code
clave key
secreto secret
internet internet
computador computer
datos data
red network
cadena chain
bloque block
bitcoin bitcoin
cripto crypto
ethereum ethereum
digital digital
minero miner
poder power
estado state
estados states
unidos united
américa america
china china
alemania germany
india india
europa europe
asia asia
rusia russia
españa spain
inglaterra england
chile chile
argentina argentina
méxico mexico
colombia colombia
perú peru
brasil brazil
canadá canada
francia france
ucrania ukraine
egipto egypt
israel israel
jerusalén jerusalem
jordán jordan
sión zion
babilonia babylon
irán iran
nación nation
pueblo people
patria homeland
frontera border
ciudad city
gobierno government
presidente president
rey king
reina queen
reino kingdom
guerra war
batalla battle
ejército army
arma weapon
espada sword
escudo shield
fuego fire
agua water
río river
cielo heaven
cielo sky
tierra earth
tierra land
mundo world
aire air
nube cloud
viento wind
lluvia rain
nieve snow
tormenta storm
estrella star
luna moon
sol sun
noche night
día day
año year
años years
hora hour
tiempo time
muerte death
vida life
vivir live
hombre man
mujer woman
niño child
familia family
padre father
madre mother
hijo son
hija daughter
hermano brother
hermana sister
amigo friend
enemigo enemy
amor love
temor fear
odio hate
esperanza hope
dolor pain
salud health
cuerpo body
sangre blood
corazón heart
espíritu spirit
alma soul
mano hand
ojos eyes
cabeza head
libertad freedom
justicia justice
verdad truth
mentira lie
bien good
malo evil
luz light
paz peace
dios god
señor lord
jesús jesus
cristo christ
mesías messiah
moisés moses
aarón aaron
david david
abraham abraham
jacob jacob
josé joseph
isaac isaac
adan adam
eva eve
noé noah
salomón solomon
maría mary
torá torah
biblia bible
profeta prophet
sacerdote priest
templo temple
ángel angel
casa home
espías spies
ladrón thief
pacto covenant
mandato command
sabiduría wisdom
juez judge
ley law
pecado sin
milagro miracle
pan bread
vino wine
aceite oil
trigo wheat
sal salt
leche milk
miel honey
semilla seed
fruto fruit
árbol tree
jardín garden
campo field
montaña mountain
desierto desert
arena sand
roca rock
piedra stone
camino path
camino road
puerta door
puerta gate
viaje journey
carro car
caballo horse
león lion
oso bear
águila eagle
oveja sheep
vaca cow
toro bull
pez fish
serpiente snake
nuevo new
grande great
blanco white
negro black
rojo red
azul blue
verde green
primer first
segundo second
tres three
cuatro four
cinco five
siete seven
diez ten
doce twelve
cien hundred
mil thousand
norte north
sur south
este east
oeste west
"""

INITIALS = "EEUU USA USD EUR BTC ETH ONU OTAN NATO FMI IMF BCE FED CIA FBI NASA UE OMS WHO OEA UNASUR ADN DNA"

# Editorial examples and short glosses, not complete book texts.
OTHER_BOOKS = {
    "Salmos 23": {
        "מזמור": "salmo", "לדוד": "de David", "רעי": "mi pastor", "אחסר": "me faltará",
        "בנאות": "en praderas de", "דשא": "hierba", "ירביצני": "me hace descansar",
        "מנחות": "descanso / ofrendas", "ינהלני": "me guía", "צלמות": "sombra de muerte",
        "עמדי": "conmigo", "שלחן": "mesa",
    },
    "Proverbios 1": {
        "משלי": "proverbios de", "שלמה": "Salomón", "דוד": "David", "חכמה": "sabiduría",
        "ומוסר": "e instrucción", "להבין": "comprender", "אמרי": "dichos de", "בינה": "entendimiento",
        "השכל": "prudencia", "צדק": "justicia", "ערמה": "astucia", "דעת": "conocimiento",
    },
    "Isaías 2": {
        "מציון": "desde Sion", "תורה": "enseñanza / ley", "מירושלם": "desde Jerusalén",
        "ושפט": "y juzgará", "בין": "entre", "לעמים": "para pueblos", "רבים": "muchos",
        "חרבותם": "sus espadas", "לאתים": "en rejas de arado", "חרב": "espada",
        "ילמדו": "aprenderán", "מלחמה": "guerra",
    },
}
