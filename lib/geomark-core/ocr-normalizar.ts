// Limpeza do texto que o OCR devolve para memoriais digitalizados do INCRA/CEER (máquina de escrever, anos 80).
// Só corrige erros que o OCR comete de forma previsível; não inventa números. O que é ambíguo (ex.: o "º" lido como dígito)
// fica para a leitura da tabela, que confere o resultado pelo fechamento da poligonal.

const MIN = "['′’´]"

/** Junta palavras partidas por hífen no fim da linha ("vi-\ncinal" -> "vicinal"). Só junta quando a próxima linha começa em minúscula. */
function juntarHifenizadas(t: string): string {
  return t.replace(/([A-Za-zÀ-ÿ])-[ \t]*\r?\n[ \t]*([a-zà-ÿ])/g, "$1$2")
}

/**
 * Normaliza o texto do OCR antes da leitura do memorial:
 *  - hifenização de fim de linha;
 *  - aspas de repetição ("), usadas na coluna OBSERVAÇÕES para repetir o texto da linha de cima;
 *  - segundos escritos com duas aspas simples ou duas linhas (′′);
 *  - "º" lido como "o", "O", "?" ou "²" entre o grau e os minutos;
 *  - zero cortado (Ø) e letra O no meio de números;
 *  - milhar separado por espaço ("1 520,02" -> "1520,02");
 *  - espaço depois da vírgula decimal da área/perímetro ("209, 3554 ha");
 *  - travessões e hífens especiais nos nomes de marco ("M–2212").
 */
export function normalizarOcr(bruto: string): string {
  let t = bruto.replace(/ /g, " ")
  t = juntarHifenizadas(t)

  // Segundos com aspas duplas escritas de outras formas: 26'' / 26′′ / 26’’ -> 26"
  t = t.replace(/(?<=\d)(?:''|′′|’’|´´)/g, '"').replace(/[“”″]/g, '"')

  // Aspas de repetição (ditto) na coluna OBSERVAÇÕES: sozinhas entre espaços, e que não sejam os segundos de um ângulo ('26 ").
  t = t.replace(new RegExp(`(?<!${MIN}\\s?\\d{1,2}(?:[.,]\\d+)?\\s*)(?<=\\s)(?:"|'')(?=\\s|$)`, "g"), " ")

  // Zero cortado (Ø, ø, ∅) colado a dígitos.
  t = t.replace(/(?<=\d)[Øø∅]/g, "0").replace(/[Øø∅](?=\d)/g, "0")

  // Grau: o "º" da máquina de escrever sai como o, O, ?, ² ou ⁰ logo antes dos minutos ("179o54'50\"", "350? 40' 26\"").
  t = t.replace(new RegExp(`(?<=\\d)\\s?[oO?²⁰ᵒ˚](?=\\s*\\d{1,2}\\s*${MIN})`, "g"), "°")

  // Letra O dentro de número (O2, 1O5) vira zero. Roda depois do grau para não confundir os dois.
  t = t.replace(/(?<=\d)O(?=\d)/g, "0").replace(/\bO(?=\d{1,2}\s*[°º˚'"])/g, "0")

  // Milhar com espaço: "1 520,02" -> "1520,02". Não junta os segundos do azimute com a distância ('58 398,61).
  t = t.replace(new RegExp(`(?<![\\d.,]|${MIN}\\s?)\\b(\\d{1,3})\\s(\\d{3}[,.]\\d{2,3})(?!\\d)`, "g"), "$1$2")

  // "209, 3554 ha" / "6.953, 942 m": espaço depois da vírgula decimal.
  t = t.replace(/(?<=\d), (?=\d{2,4}\s*(?:ha|m)\b)/g, ",")

  // Marco com travessão: "M–2212", "NF—373" -> "M-2212".
  t = t.replace(/\b([A-Z]{1,3})\s*[–—‐‑−]\s*(?=\d)/g, "$1-")

  return t
}
