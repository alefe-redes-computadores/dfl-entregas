'use strict';
/**
 * Contratos de experiência: protegem a finalidade (toque, leitura, alcance), nunca um valor exato de classe.
 * Um redesenho autorizado pode trocar cor, raio, recuo ou altura sem tocar nos testes; perder a finalidade reprova.
 */
/** Alvo de toque de pelo menos 40px (min-h/h em escala Tailwind ou em px). */
const touchTarget = (source) => /(?:min-h|(?<![\w-])h)-(?:1[0-9]|[2-9]\d)(?![\w.[])|(?:min-h|(?<![\w-])h)-\[(?:4\d|[5-9]\d|\d{3,})px\]/.test(source);
/** A ação de baixa se adapta: fileira que quebra, botão que ocupa o espaço e não encolhe abaixo do toque, com e sem rótulo. */
const completionRowAdapts = (card) => {
  const branches = card.match(/completionIconOnly \? '([^']*)' : '([^']*)'/);
  return Boolean(branches) && branches.slice(1).every(c => /(?<![\w-])flex-1(?![\w-])/.test(c) && /min-w-\[(?:4\d|[5-9]\d)px\]/.test(c))
    && /className="[^"]*\bflex\b[^"]*\bflex-wrap\b[^"]*"/.test(card);
};
/** O contêiner do cartão anima só cor: nada de transition-all nem de propriedades de layout nele. */
const cardAnimatesColorOnly = (source) => {
  const roots = (source.match(/[`"'][^`"'\n]*[`"']/g) || []).filter(c => /(?<![\w-])relative(?![\w-])/.test(c) && /(?<![\w-])overflow-hidden(?![\w-])/.test(c) && /transition/.test(c));
  return roots.length > 0 && roots.every(c => !/transition-all|transition-\[[^\]]*(?:height|width|margin|padding)/.test(c));
};
/** Controle com esse nome acessível fica visível no celular (nunca `hidden` à espera de tela grande). */
const visibleGroup = (source, label) => {
  const tag = source.split('\n').find(line => line.includes(`aria-label="${label}"`)) || '';
  return Boolean(tag) && !/(?<![\w:-])hidden(?![\w-])/.test(tag.slice(tag.indexOf(`aria-label="${label}"`)));
};
module.exports = { visibleGroup, touchTarget, completionRowAdapts, cardAnimatesColorOnly };
