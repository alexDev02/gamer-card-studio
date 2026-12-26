import { h, lang, mount, t } from "../ui/common";

mount(h("h1", {}, t.title), h("a", { href: `/decks/studio-a?lang=${lang}` }, t.create));
