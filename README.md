# Configurador de badges, pins y aros PCB

Herramienta web para diseñar badges, pins y aros electrónicos fabricados en PCB o fresados en una CNC Makera Z1. Todo corre en el navegador, en un solo archivo: `index.html`.

## Qué hace

**Configurador**
- Carga un dibujo SVG, las capas SVG de una placa de hasta 2 caras, o sus Gerber (sueltos o en ZIP).
- Agrega interacciones sobre el dibujo: LEDs de patitas o SMD, LEDs RGB WS2812B, zonas termocrómicas con calefactor, sensor de toque y botón. Detecta formas que parecen ojos para centrar LEDs en ellas.
- Calcula resistencias, consumo, autonomía, peso y batería, y avisa de problemas antes de fabricar.
- Dos acabados: PCB de fábrica (máscara de color + ENIG) o cobre fresado en la Makera Z1.

**Exportación**
- Gerber RS-274X (mm) y taladrado Excellon.
- Script de Python para KiCad 8/9 (contorno, huellas, vías y pistas).
- Contorno en DXF y SVG, arte por capa, ficha JSON y lista de materiales CSV.
- ZIP de fabricación con todo lo anterior.

**Visor Gerber**
- Muestra frente, reverso y capa por capa con [tracespace](https://github.com/tracespace/tracespace) (pcb-stackup 4.2.8, licencia MIT).
- Acepta el diseño del configurador, Gerber sueltos, ZIP o SVG por capa (los convierte a Gerber).

## Uso

Abre `index.html` en un navegador moderno. Las librerías se cargan desde CDN:

- `pcb-stackup@4.2.8` y `gerber-to-svg@4.2.8` (tracespace) desde jsDelivr
- `jszip@3.10.1` desde cdnjs

El botón de descarga directa funciona dentro de claude.ai. Fuera de ahí, usa los botones de copiar o adapta la función `saveZip` para descargar con un enlace normal.

### Abrir el script en KiCad

1. Abre el editor de PCB de un proyecto nuevo.
2. Ve a **Herramientas › Consola de scripting**.
3. Ejecuta: `exec(open(r'RUTA/badge_kicad.py', encoding='utf-8').read())`

Si faltan huellas, edita la línea `FP_DIR = ...` con la carpeta de huellas de tu instalación.

## Novedades v2

- **Deshacer y rehacer** (botones ↶ ↷, Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z) para cualquier cambio: piezas, opciones, forma, color y el dibujo cargado. Hasta 100 pasos.
- **Control**: elige el microcontrolador o deja *Automático* (el más barato que alcance): ATtiny10, ATtiny202, ATtiny412, CH32V003J4, CH32V003F4, ATtiny1616; a mano también ESP32-C3 (WiFi/BT) y RP2040. Avisa si faltan patas o el voltaje no calza.
- **Supercondensadores** como fuente: 1 F 5,5 V (moneda) y 15 F 2,7 V (cilindro), con autonomía en minutos y avisos.
- **Piezas visibles fijas, piezas técnicas libres**: LEDs, luces, zonas termocrómicas, toque y botón los ubicas tú; la energía y el control aparecen en gris como provisionales y los ubica KiCad.
- **Pedido para KiCad** (`pedido_<nombre>.json`, esquema en `docs/pedido_badge.schema.json`): en *Exportar › Pedido para KiCad* descárgalo y en Claude escribe «Genera en KiCad el pedido adjunto». La skill `pedido-badge-kicad` (copia en `docs/skill-pedido-badge-kicad/`) lo arma con Copper: esquemático, PCB con tus piezas bloqueadas, ruteo, GND, arte, ERC/DRC y paquete JLCPCB. Ejemplo: `ejemplos/pedido_buho.json`.

## Pruebas

```bash
npm install
npm test   # Playwright + Chrome del sistema; las librerías CDN se sirven desde node_modules
```

## Ejemplos

- `ejemplos/gerber-buho/`: Gerber del búho de ejemplo, generados por el configurador.
- `ejemplos/capas-svg/`: SVG por capa de una placa de prueba de 2 caras (incluye una capa interna para probar que se descarta).

## Limitaciones conocidas

- Las huellas de los componentes son aproximadas: sirven para prototipos en la Z1 y para visualizar. Para pedir a fábrica, termina la placa en KiCad y exporta los Gerber desde ahí.
- Los textos de los SVG no pasan a Gerber: conviértelos a trazados.
- En Gerber importados, las zonas con polaridad de borrado se dibujan rellenas en la vista previa.
- No se revisan colisiones entre los componentes agregados y los de una placa importada.

## BOM interactivo

La pestaña **BOM interactivo** (`#bom`) muestra placas generadas en KiCad con
[InteractiveHtmlBom](https://github.com/openscopeproject/InteractiveHtmlBom) (licencia MIT): la placa por ambas caras y
la lista de piezas, enlazadas entre sí. También se puede arrastrar un `ibom.html` propio para verlo sin subirlo.

Para publicar una placa nueva:

1. En KiCad: Herramientas › Complementos externos › Generate Interactive HTML BOM.
2. Copia el `.html` generado a `boms/<nombre>.html`.
3. Agrega una entrada a la lista `IBOMS` en `index.html` (`id`, `name`, `desc`, `file`).

## Sujeciones movibles

Cada sujeción (agujeros de cordón, gancho o argolla, conector SAO, poste de broche, imán) aparece en la mesa con un
círculo punteado: se arrastra o se escriben sus coordenadas X/Y en el panel. La posición se guarda por tipo de pieza y
de sujeción, entra al deshacer/rehacer y se usa en todas las exportaciones. «Posición automática» la devuelve a su
lugar calculado. Si queda fuera de la placa o pegada al borde, aparece un bloqueo en «Revisiones antes de fabricar».
En el pedido para KiCad, las sujeciones movidas a mano van con `posicion_mm` y Copper las deja ahí.

## LEDs en el reverso y ventanas translúcidas

Los LEDs (y los LEDs de colores) pueden ir en la **cara reverso**: se usan piezas de montaje inverso (LED 1206 de
montaje inverso, SK6812MINI-E) que iluminan hacia la placa. Su luz se ve por delante a través de una
**ventana translúcida**: una zona sin cobre en ninguna cara y, por defecto, sin máscara, donde la fibra de vidrio FR4
queda a la vista y difunde la luz. Las ventanas se eligen solo entre las **superficies negras cerradas del SVG importado**:
cada zona negra visible por separado, aunque sea un hueco dentro de una forma blanca (se marcan en amarillo al activar
la herramienta). Toman su silueta exacta y las islas claras de adentro (p. ej. el brillo de un ojo) conservan su arte;
no hay ventanas genéricas. Los LEDs se
colocan a mano, exactamente donde se toca el dibujo. Las revisiones avisan si un LED del reverso
no tiene ventana, si una pista o una pieza del reverso queda detrás, o si la ventana pisa una zona termocrómica.
Gerber, script de KiCad (áreas prohibidas + aberturas de máscara), JSON y pedido (`ventanas`) incluyen las ventanas.

## Luces LED

Encapsulados: SMD 0402, 0603, 0805, 1206 y 3030 (alta potencia, 1 W) y THT de 3, 5 y 10 mm. Cada LED elige su
**voltaje** (según el color o un valor fijo; el 3030 en versión de 3 V o 6 V) y su **corriente**, limitada al máximo de
su encapsulado (0402: 10 mA, 0603: 20 mA, 0805: 25 mA, 1206: 30 mA, THT 3/5 mm: 20 mA, 10 mm: 30 mA, 3030: 350 mA a
3 V o 150 mA a 6 V). Con eso se calculan la resistencia (y su encapsulado según la potencia), el consumo y la
autonomía. Sobre 20 mA el microcontrolador enciende el LED con un MOSFET AO3400A. Las revisiones avisan si la batería no
alcanza el voltaje del LED o su corriente. El pedido para KiCad lleva el código LCSC cuando hay una pieza con stock
en JLC (0603/0805 rojo, 0603 blanco, 0805 verde, 1206 rojo, 3030 blanco XINGLIGHT XL-3030).

## Pilas pequeñas y portapilas

Además de CR2032, CR1220, LiPo y supercondensadores: **CR1130** (3 V, 48 mAh), **LR1130/AG10** (alcalina 1,5 V, 44 mAh),
**SR1130/390** (óxido de plata 1,55 V, 85 mAh) y **SR421SW/348** (1,55 V, 12 mAh, 4,8 mm). Cada pila elige su
**soporte**: portapilas SMD de 11,6 mm MPD BK-1120-SM (tipo HR1130) para las 1130; Keystone 2994 (SMD, hoja K75P8) o
2995 (THT) para la SR421SW; Keystone 3001 (THT) o 3000 (SMD) para la CR1220. Las pilas de 1,5 V no alcanzan para LEDs
ni microcontroladores (avisa con un bloqueo). Las huellas que KiCad no trae (BK-1120-SM, 2994, 2995) son aproximadas
en el configurador; el pedido le indica a Copper que las dibuje desde la hoja de datos.

## Batería y chip de control a mano

En la vista **Reverso** (o Capas), la batería y el chip de control tienen un contorno punteado: se arrastran o se escriben
sus coordenadas X/Y en el panel. La posición se guarda por tipo de pieza, entra al deshacer/rehacer, el cableado de la exportación la sigue
y el pedido para KiCad la lleva como `posicion_mm` (Copper la respeta). «Posición automática» la devuelve. Las revisiones
bloquean si quedan fuera de la placa y avisan si el chip queda encima de la batería.

## Elevador de voltaje TPS61220

Si la pila no alcanza el voltaje del circuito (LR1130, SR1130 y SR421SW, de 1,5–1,55 V), se agrega en forma automática un
elevador **TPS61220** (TI, LCSC C15421: entrada desde 0,7 V, 5,5 µA en reposo) con salida elegible de **2,0 V** (por
defecto, mínimo consumo para el ATtiny10), 2,1 V o 2,2 V (más margen para LEDs rojos). El divisor se calcula con
Vout = 0,5 V × (1 + R1/R2) (2,0 V: 390 kΩ / 130 kΩ; 2,2 V: 680 kΩ / 200 kΩ), con bobina de 4,7 µH y condensadores de
10 µF. La autonomía y el pico de corriente se calculan del lado de la pila con 80 % de eficiencia. Se puede desactivar
(«Nunca») y el pedido para KiCad lo describe en `energia.elevador`.

## Margen, vista sin cableado y elevador movible

- «Medida del dibujo» muestra ancho × alto (el control mueve la medida mayor; la otra sigue la proporción); el margen se suma por fuera, así que al subirlo la placa crece.
- La vista de la placa ya no dibuja pistas: muestra solo piezas, arte y ventanas. Gerber, DXF y el script de KiCad
  siguen trazando el cableado al exportar.
- Las piezas del elevador (U3, L1, C10, C11, R20, R21) se mueven igual que la batería y el chip: arrastre en la vista
  trasera o de capas, X/Y en el panel, «Posición automática», y `posicion_mm` en el pedido.
- La vista acota el dibujo en ámbar (abajo y a la derecha) y la placa en verde (arriba y a la izquierda).
- El bloque del elevador se ubica solo donde quepa entero, sin pisar la pila ni el chip. Al arrastrar U3 el resto del
  bloque lo acompaña; cada pieza también se puede mover por separado. Si alguna queda fuera, la revisión lo bloquea y
  dice cuáles.

## Fuentes de energía y controladores (dic. 2026)

- **Entrada de energía** separada de la batería: USB-C hembra (16P o 6P solo carga), micro-USB, USB-C macho, USB-A macho,
  JST-PH 2,0 y JST-XH 2,5 (portapilas o LiPo externa a 3, 3,7, 4,5 o 5 V). Con pila de botón no se ofrece.
- **Sin batería**: la pieza funciona enchufada; el conector reemplaza a la pila y la autonomía es ilimitada.
- **LiPo pequeñas**: 20, 40 y 110 mAh (además de 70 y 180), con conector JST-PH, JST-SH o soldadas a pads. El cargador TP4054
  ajusta su resistencia PROG a ~0,5 C.
- **Controladores**: ESP32-C3 SuperMini (placa con USB-C propio, que también puede alimentar la pieza) y temporizadores TLC555,
  NE555 y TLC556 para parpadear LEDs sin programar (ritmo elegible, LEDs juntos o alternados, dos ritmos con el 556).
- **Dónde comprar en Chile**: bajo «Control» aparece dónde conseguir la batería, el conector y el controlador elegidos.
- **Voltaje y corriente** de cada batería en la lista de Energía (voltaje nominal, capacidad y corriente máxima) y en la ficha
  técnica (rango de voltaje y corriente máxima).
- **LIR2450**: pila de botón recargable Li-ion (3,6 V, 120 mAh, máx. 240 mA, Ø24,5 mm) con portapilas de 24,5 mm (huella
- **LIR2032, LIR2025 y LIR1632**: recargables de botón Li-ion (3,6 V; 40/25/30 mAh; máx. 40/25/30 mA). Las de 20 mm usan el Keystone 3034 de la CR2032; la LIR1632 usa un portapilas de 16 mm aproximado (`badge:BatteryHolder_1632_SMD_1x16mm`, KiCad no trae uno). Todas llevan cargador TP4054 a 0,5 C como máximo y entrada USB. La LIR2032 se encuentra en Mercado Libre Chile.
- **LEDs RGB direccionables** (todos en una sola cadena, un pin): WS2812E-1313 (1,3 mm), XL-0807 (2,0 × 1,8 mm), WS2812B-2020, SK6812MINI 3535, WS2812B 5050, WS2812D-F5/F8 THT de 5 y 8 mm, y SK6812MINI-E de montaje inverso para el reverso. Cada tipo trae su pieza LCSC con stock en JLC, su huella KiCad, su consumo y su voltaje mínimo (avisa si la batería no alcanza). LEDs de un color THT de 1,8 y 8 mm además de 3, 5 y 10 mm. Se corrigió la huella del SK6812MINI-E al nombre de KiCad 10.
- **Cara «Reverso (la luz NO atraviesa la fibra)»** para LEDs de un color y RGB: un LED normal soldado en el reverso que ilumina hacia afuera (brillo trasero, halo). No pide ventana y en el pedido va con `funcion.luz: "hacia_afuera"`; el de montaje inverso queda como `"atraviesa_fibra"`.
- **Montaje inverso con agujero:** los LEDs de montaje inverso llevan la lente metida en un agujero de la placa (sin él no asientan). El 1206 usa la huella de KiCad `LED_1206_3216Metric_ReverseMount_Hole1.8x2.4mm` (agujero ovalado de 1,8 × 2,4 mm, patas a ±1,55 mm) y el SK6812MINI-E un recorte de ~3,4 × 3,0 mm con las patas a ±2,725 mm. El agujero sale en Edge.Cuts, se ve en la vista previa y va en el pedido como `funcion.agujero_mm`. La ventana translúcida pasa a ser opcional (halo difuso). LEDs 1206 de montaje inverso con stock en JLC: rojo, verde y azul; en la Z1 sirve un 1206 común transparente dado vuelta, soldado a mano.
  aproximada) y cargador TP4054 a 0,5 C desde la entrada USB.

