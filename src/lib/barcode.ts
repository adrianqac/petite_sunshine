import bwipjs from "bwip-js/node";

/**
 * Ancho de cada barra mínima: 0.25 mm son exactamente 2 puntos de una térmica
 * de 203 dpi. Con un ancho "a ojo" cada barra caería entre puntos y el lector
 * las confundiría.
 */
const MODULE_MM = 0.25;

/**
 * Código de barras Code 128 de una prenda como SVG. Lleva el mismo código que
 * está escrito en la etiqueta, así que la pantalla de venta funciona igual si se
 * escanea (pistola USB o cámara) o si se teclea a mano cuando la etiqueta se
 * maltrata. El alto lo pone quien lo muestra; el ancho ya viene en milímetros.
 */
export function itemBarcodeSvg(code: string): string {
  const svg = bwipjs.toSVG({ bcid: "code128", text: code, scale: 1, height: 10, includetext: false });
  const modules = Number(/viewBox="0 0 (\d+)/.exec(svg)?.[1]);
  return svg.replace(
    "<svg ",
    `<svg width="${modules * MODULE_MM}mm" preserveAspectRatio="none" shape-rendering="crispEdges" `,
  );
}
