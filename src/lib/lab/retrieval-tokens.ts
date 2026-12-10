const STOP = new Set(
  "about after again against also although always among another because been before being between both cannot could does doing during each either else even ever every from further have having here however into itself just like make many might more most much must never only other otherwise over perhaps rather really same should since some such than that their them then there these they thing things this those though through thus under until upon very what when where whether which while whom whose will with within without would your yours what's that's it's isn't don't doesn't".split(
    " ",
  ),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? [])
    .filter((w) => w.length >= 4 && !STOP.has(w))
    .map(stem);
}

function stem(w: string): string {
  return w
    .replace(/'s$/, "")
    .replace(/(ies)$/, "y")
    .replace(/(ness|ment|ings|ing|ed|es|s)$/, "")
    .slice(0, 12);
}
