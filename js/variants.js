// British spelling is what Malaysian schools teach, so it's the only spelling
// the word bank stores. But an American spelling isn't the same kind of mistake
// as a genuine misspelling — a child who types "favorite" knows the word. So
// those get their own answer state: half points, and a friendly note explaining
// the difference instead of a red cross.
(function (root) {
  // american -> british
  const US_TO_UK = {
    favorite: "favourite",
    color: "colour",
    colors: "colours",
    colorful: "colourful",
    flavor: "flavour",
    honor: "honour",
    humor: "humour",
    labor: "labour",
    neighbor: "neighbour",
    neighbors: "neighbours",
    behavior: "behaviour",
    harbor: "harbour",
    rumor: "rumour",
    savior: "saviour",
    center: "centre",
    centers: "centres",
    theater: "theatre",
    meter: "metre",
    liter: "litre",
    fiber: "fibre",
    realize: "realise",
    realized: "realised",
    organize: "organise",
    organized: "organised",
    recognize: "recognise",
    recognized: "recognised",
    apologize: "apologise",
    memorize: "memorise",
    analyze: "analyse",
    paralyze: "paralyse",
    criticize: "criticise",
    specialize: "specialise",
    traveled: "travelled",
    traveling: "travelling",
    traveler: "traveller",
    canceled: "cancelled",
    modeling: "modelling",
    jewelry: "jewellery",
    defense: "defence",
    offense: "offence",
    license: "licence",
    practice: "practise",
    pretense: "pretence",
    program: "programme",
    catalog: "catalogue",
    dialog: "dialogue",
    gray: "grey",
    plow: "plough",
    donut: "doughnut",
    check: "cheque",
    tire: "tyre",
    curb: "kerb",
    pajamas: "pyjamas",
    mustache: "moustache",
    aluminum: "aluminium",
    airplane: "aeroplane",
    math: "maths",
    aging: "ageing",
    judgment: "judgement",
    skeptical: "sceptical",
    mold: "mould",
    smolder: "smoulder",
    encyclopedia: "encyclopaedia",
    maneuver: "manoeuvre",
    archeology: "archaeology",
    esthetic: "aesthetic",
    anesthetic: "anaesthetic",
    diarrhea: "diarrhoea",
    fulfill: "fulfil",
    enroll: "enrol",
    installment: "instalment",
    skillful: "skilful",
    willful: "wilful",
  };

  // Is `attempt` the American form of `target`? Also catches the regular
  // -ize/-ise and -or/-our families that aren't in the table above, so the
  // list doesn't have to be exhaustive.
  function isAmericanFormOf(attempt, target) {
    if (attempt === target) return false;
    if (US_TO_UK[attempt] === target) return true;
    if (attempt.endsWith("ize") && target === attempt.slice(0, -3) + "ise") return true;
    if (attempt.endsWith("ized") && target === attempt.slice(0, -4) + "ised") return true;
    if (attempt.endsWith("izing") && target === attempt.slice(0, -5) + "ising") return true;
    if (attempt.endsWith("ization") && target === attempt.slice(0, -7) + "isation") return true;
    if (attempt.endsWith("or") && target === attempt.slice(0, -2) + "our") return true;
    if (attempt.endsWith("ors") && target === attempt.slice(0, -3) + "ours") return true;
    if (attempt.endsWith("er") && target === attempt.slice(0, -2) + "re") return true;
    return false;
  }

  root.Variants = { US_TO_UK: US_TO_UK, isAmericanFormOf: isAmericanFormOf };
})(typeof window !== "undefined" ? window : globalThis);
