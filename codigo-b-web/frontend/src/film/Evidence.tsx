import { DataTable } from './DataTable'
import written from './media/Pruebas/10-escrito.png'
import read from './media/Pruebas/11-leido.png'
import positions from './media/Pruebas/Posiciones.tsv?url'
import queries from './media/Pruebas/Consultas.json?url'
import recording from './media/shamar.mp4'
import original from './media/Guion-original.json'

const sources = {
  title: 'Fuentes de la historia',
  content: <ol className="edition-sources">
    {original.sources.map(({ url, title, note }) => <li key={url}>
      <a href={url} target="_blank" rel="noreferrer">{title}</a>
      <p>{note}</p>
    </li>)}
  </ol>,
}

export const notebook = [
  {
    title: 'Qué devolvió el sistema',
    content: <>
      <small>Búsqueda pública / Playwright / Edge</small>
      <p>Modo latino, estándar, ambas direcciones, Pentateuco. Los saltos cambian para no exceder las 64 hojas que admite el visor. Cada tanda secundaria se hizo sobre todas las hojas del intervalo indicado.</p>
      <DataTable label="Tandas latinas">
        <thead><tr><th scope="col">Principal</th><th scope="col">1 a 10.000</th><th scope="col">Rango filmado</th><th scope="col">Hojas</th><th scope="col">Máximo del diccionario</th></tr></thead>
        <tbody>
          <tr><td>VATICANO</td><td>2</td><td>1 a 10.000</td><td>2</td><td>H. 1 · 35 · salto 7.614</td></tr>
          <tr><td>ALIEN</td><td>10.000*</td><td>1 a 25</td><td>30</td><td>H. 12 · 24 · salto 16</td></tr>
          <tr><td>FUTURO</td><td>282</td><td>1 a 2.000</td><td>60</td><td>H. 54 · 35 · salto 23</td></tr>
        </tbody>
      </DataTable>
      <p>* El sitio cortó la consulta amplia de ALIEN en 10.000. El recuento independiente local con las mismas reglas dio 15.351. No se analizaron todas esas hojas en 3D. Otras consultas amplias: CIELO, 4.830; TIEMPO, 388.</p>
      <h3>¿En la misma hoja o en la misma celda?</h3>
      <DataTable label="Recorridos e intersecciones">
        <thead><tr><th scope="col">Hoja de búsqueda</th><th scope="col">Recorridos devueltos</th><th scope="col">Intersecciones con la principal</th></tr></thead>
        <tbody>
          <tr><td>VATICANO</td><td>PAPA: 1, hoja 2. SECRETO, OCULTO, IGLESIA, ARCHIVO y FATIMA: 0.</td><td>Ninguna. En la hoja 1 se marcó la glosa «a nosotros» del diccionario.</td></tr>
          <tr><td>ALIEN</td><td>NAVE: 50. LUZ: 38. DIOS: 4. MARTE: 3. NEFILIM y VIGILANTES: 0.</td><td>NAVE: 5 rutas en las hojas 7, 14, 18 y 28. En la 18 dos tocan la misma celda. MARTE: 1, en la hoja 1.</td></tr>
          <tr><td>FUTURO</td><td>HUMANO: 1, hoja 35. VIAJE: 9. REGRESO, MAQUINA e HISTORIA: 0.</td><td>Ninguna. IA fue rechazada: el mínimo es de tres letras procesadas. No es un cero.</td></tr>
        </tbody>
      </DataTable>
      <p><b>Cómo se eligió cada giro.</b> Se tomó el mayor número de recorridos del diccionario que tocan la principal en una hoja, no el número de palabras distintas. La hoja 54 de FUTURO tiene 35 según el contador de la API; la lista abreviada del visor muestra 10 destacados. La toma 07 añade el máximo de rutas solicitadas: NAVE en la hoja 18.</p>
      <p><b>Lectura editorial.</b> «A nosotros», «enviaré» y «nuestro Dios» son glosas escogidas después de ver los resultados. No forman una oración en el texto. Ningún conteo mide la probabilidad de una profecía.</p>
    </>,
  },
  {
    title: 'Cómo volver a la letra',
    content: <>
      <small>Control de transcripción / Registro 15:27</small>
      <ol><li>En <a href="#app">Código B</a>, abrir Explorar. Elegir Latino, Estándar, Ambas. Escribir ALIEN. Salto mínimo 1, máximo 25 y hasta 10.000 registros. Buscar.</li>
      <li>En Vista 3D, con las 30 hojas activas, añadir MARTE y luego MARTA, por separado. Seleccionar la hoja 1. Cambiar a Vista en plano. Ambas trazan la misma diagonal.</li>
      <li>En Explorar, hoja 1, localizar en hebreo <bdi dir="rtl">ויגרשאתהאדם</bdi> como término secundario contiguo. Abrir Referencias del lector. Las posiciones del texto parten de 1; filas y columnas, de 0.</li></ol>
      <div className="edition-proof">ALIEN   4162   <b>4155</b>   4148   4141   4134   /   paso -7<br />
      MARTE   4121   <b>4155</b>   4189   4223   4257   /   paso +34<br />
      MARTA   4121   <b>4155</b>   4189   4223   4257   /   paso +34</div>
      <p><span lang="he" dir="rtl">ויגרש את ה<mark>א</mark>דם</span>   Génesis 3:24. Espacios añadidos para leer. La álef de <bdi dir="rtl">אדם</bdi> está en 4.155.</p>
      <p>El paso +34 describe este recorrido en particular, no una regla general del visor. La respuesta de asociaciones devuelve el mismo patrón <bdi dir="rtl">אתראמ</bdi> para MARTE y MARTA. Las hojas 1, 24 y 29 tienen las mismas rutas, y solo la primera cruza ALIEN. Esta prueba revela una ambigüedad, no una estimación del azar.</p>
      <h3>Verificación fuera del visor</h3>
      <p>Se cotejaron el archivo local PENTA.H y la huella informada por el servidor: 304.858 letras, Windows-1255, con formas finales normalizadas para comparar. Se leyeron las posiciones de cada resultado y se repitió el conteo en ambos sentidos, sin depender de la imagen.</p>
      <p>Un barrido lineal sin filtros da 40 para ALIEN de 1 a 25. El motor excluye, en su orientación interna positiva, los saltos menores que 41 cuya secuencia no cabe en 41 columnas. Al reproducir esa regla quedan 30. Se verificaron las celdas comunes de las rutas devueltas, no todas las rutas posibles del diccionario.</p>
      <p><b>Otras comprobaciones.</b> El ejemplo de Rabin fija el salto en 4.772: cruce en 12:20, posición 259.018. La búsqueda hebrea <bdi dir="rtl">הנפליםהיו</bdi> con salto 1 empieza en 6.970. Ambas son consultas distintas de las tres tandas latinas.</p>
    </>,
  },
  sources,
]

export const checks = [
  {
    title: 'Prueba reproducible · La tarea del guardián',
    content: <>
      <p>El programa consulta el Pentateuco, no 1 Enoc. En la <a href="#app">web pública</a>, usar <strong>Hebreo · Estándar · Adelante · salto mínimo 1 · máximo 1 · 10.000 registros</strong>. Escribir <bdi lang="he">שמר</bdi> sin puntos ni espacios. El salto 1 lee letras consecutivas. Los números de posición son los de PENTA.H, desde 1, no una numeración universal. Las tres consonantes pueden formar parte de palabras diferentes. No son el nombre propio de los Vigilantes.</p>
      <DataTable label="Posiciones de las tres consonantes">
        <thead><tr><th scope="col">Resultado</th><th scope="col">Posición</th><th scope="col">Cómo leerlo</th></tr></thead>
        <tbody>
          <tr><td>1</td><td>2.386</td><td><a href="https://www.sefaria.org/Genesis.2.15?lang=bi" target="_blank" rel="noreferrer">Génesis 2:15</a>: el ser humano recibe la tarea de cultivar y cuidar el jardín.</td></tr>
          <tr><td>2</td><td>4.199</td><td><a href="https://www.sefaria.org/Genesis.3.24?lang=bi" target="_blank" rel="noreferrer">Génesis 3:24</a>: guardar el camino al árbol de la vida. La álef de 4.155 está 44 posiciones antes.</td></tr>
          <tr><td>3</td><td>4.615</td><td><a href="https://www.sefaria.org/Genesis.4.9?lang=bi" target="_blank" rel="noreferrer">Génesis 4:9</a>: Caín y el guardián de su hermano.</td></tr>
          <tr><td>4</td><td>15.391</td><td><a href="https://www.sefaria.org/Genesis.13.6?lang=bi" target="_blank" rel="noreferrer">Génesis 13:6</a>: falso positivo semántico en רכושם רב. La mem final se normaliza; la coincidencia atraviesa un espacio.</td></tr>
          <tr><td>5</td><td>19.514</td><td><a href="https://www.sefaria.org/Genesis.17.9?lang=bi" target="_blank" rel="noreferrer">Génesis 17:9</a>: guardar la alianza, Abraham y sus descendientes.</td></tr>
          <tr><td>206</td><td>302.428</td><td><a href="https://www.sefaria.org/Deuteronomy.32.46?lang=bi" target="_blank" rel="noreferrer">Deuteronomio 32:46</a>: inculcar a los hijos la observancia de la enseñanza. Cotejo externo.</td></tr>
          <tr><td>207</td><td>303.222</td><td><a href="https://www.sefaria.org/Deuteronomy.33.9-11" target="_blank" rel="noreferrer">Deuteronomio 33:9</a>: Leví, hermanos, hijos y guardar la palabra. Cotejo externo.</td></tr>
        </tbody>
      </DataTable>
      <p>El visor indica «Sin referencia exacta» en los dos últimos. La identificación es por comparación con el texto, no una referencia devuelta por el motor. La bendición de Leví tiene contexto propio: no es una respuesta literal a Caín. El paralelismo narrativo es una lectura editorial. No se ha establecido qué diferencia concreta impide la asignación automática del versículo.</p>
    </>,
  },
  {
    title: 'La prueba de una letra',
    content: <>
      <p>En <a href="https://kcbn.org/en-literal/Deut/33/9" target="_blank" rel="noreferrer">Deuteronomio 33:9, con nota textual</a>, lo escrito y lo leído se distinguen como <em>ketiv</em> y <em>qere</em>. En este pasaje: <bdi lang="he">בנו</bdi> y <bdi lang="he">בניו</bdi>. No se alteró el corpus. Se probó cada forma dentro del mismo fragmento. No se está contando cuántas veces aparece la palabra «hijos» sola.</p>
      <ul>
        <li><bdi lang="he">ואתבנולאידעכישמרו</bdi> → 1 resultado; inicio 303.209. <a href={written} target="_blank" rel="noreferrer">Captura</a>.</li>
        <li><bdi lang="he">ואתבניולאידעכישמרו</bdi> → 0 resultados. <a href={read} target="_blank" rel="noreferrer">Captura</a>.</li>
      </ul>
    </>,
  },
  {
    title: 'Otras intuiciones que pasaron por el buscador',
    content: <>
      <ul>
        <li><bdi lang="he">שומר</bdi> → 0 con estos parámetros. No implica que falte el concepto de guardián. <a href="https://www.blueletterbible.org/lexicon/h8104/nkjv/wlc/0-2/" target="_blank" rel="noreferrer">Léxico hebreo</a>.</li>
        <li><bdi lang="he">השמראחיאנכי</bdi> → 1; inicio 4.614. La frase comienza una posición antes de las tres consonantes.</li>
        <li><bdi lang="he">נחשתוברזל</bdi> → 1; inicio 5.191. <a href="https://www.sefaria.org/Genesis.4.22?lang=bi" target="_blank" rel="noreferrer">Génesis 4:22</a>. Cobre o bronce y hierro, según la traducción.</li>
        <li><bdi lang="he">ואיננוכילקחאתואלהים</bdi> → 1; inicio 6.428. <a href="https://www.sefaria.org/Genesis.5.24" target="_blank" rel="noreferrer">Génesis 5:24</a>.</li>
        <li><bdi lang="he">בניהאלהים</bdi> → 2; inicios 6.864 y 7.007. <a href="https://www.sefaria.org/Genesis.6.2?lang=en" target="_blank" rel="noreferrer">Génesis 6:2-4</a>.</li>
      </ul>
    </>,
  },
  {
    title: 'Procedencia y límites',
    content: <>
      <p>Grabación de prueba y capturas de la web pública con Playwright y Edge, sesión nueva, sin inicio de sesión. En la grabación se ven las cinco primeras entradas, luego «Último», después «Anterior» y la comparación de las dos frases. El guion omite algunos resultados intermedios para el montaje. Los controles finales están en la carpeta Pruebas. Las posiciones de las ocho búsquedas hebreas se compararon con un barrido independiente sobre el archivo local, incluida la normalización de las cinco letras finales. En la serie principal hay 200 secuencias literales שמר y 7 adicionales שםר. Esta es una comprobación de texto, no una prueba estadística, sobrenatural ni de viajes temporales.</p>
      <ul>
        <li><a href={recording} target="_blank" rel="noreferrer">Grabación continua de la prueba</a> · <a href={queries} target="_blank" rel="noreferrer">Consultas, huella y posiciones</a> · <a href={positions} target="_blank" rel="noreferrer">Tabla de las 207 coincidencias</a>.</li>
        <li>Los clips 00-07 y las consultas latinas pertenecen al <a href="#archivo/dossier">episodio original</a>. Las coincidencias MARTE/MARTA son búsquedas latinas en matrices, no la nueva búsqueda hebrea de paso uno.</li>
      </ul>
    </>,
  },
  {
    title: 'Fuentes sobre los Vigilantes',
    content: <>
      <ul>
        <li><a href="https://www.deadseascrolls.org.il/explore-the-archive/manuscript/4Q201-1?locale=en_US" target="_blank" rel="noreferrer">Archivo de los manuscritos del mar Muerto: 4Q201</a>. Fragmentos arameos de la cueva 4 de Qumrán. <a href="https://intertextual.bible/read/4q201" target="_blank" rel="noreferrer">Texto de consulta de 4Q201</a>: generación distante, juramento, gigantes y conocimientos. No atribuir al fragmento íntegro todos los episodios de 1 Enoc.</li>
        <li><a href="https://en.wikisource.org/wiki/The_Book_of_Enoch_(Charles)/Chapter_06" target="_blank" rel="noreferrer">1 Enoc 6</a> y <a href="https://en.wikisource.org/wiki/The_Book_of_Enoch_(Charles)/Chapter_08" target="_blank" rel="noreferrer">8</a>: temor del jefe del grupo, juramento y metalurgia.</li>
        <li><a href="https://en.wikisource.org/wiki/The_Book_of_Enoch_(Charles)/Chapter_13" target="_blank" rel="noreferrer">1 Enoc 13</a> y <a href="https://en.wikisource.org/wiki/The_Book_of_Enoch_(Charles)/Chapter_14" target="_blank" rel="noreferrer">14</a>: petición de perdón y respuesta en visión. Los diálogos de Marta no figuran en estos textos.</li>
      </ul>
    </>,
  },
  { ...sources, title: 'Fuentes del episodio original' },
]
