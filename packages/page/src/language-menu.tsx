import { isLanguage, LANGUAGES } from '@monster-oven/core';
import { Button, IconButton, Menu } from '@viraui/react';
import { Languages } from 'lucide-react';
import { useSpoken, WORDS } from './languages/speak.tsx';

/** `short` is without its name, where there is no room for it. */
export function LanguageMenu({ short = false }: { readonly short?: boolean }) {
  const { language, words, onChoose } = useSpoken();
  const label = `${words.language}: ${words.name}`;
  return (
    <Menu>
      <Menu.Trigger
        render={
          short ? (
            <IconButton variant="secondary" icon={<Languages />} aria-label={label} />
          ) : (
            <Button size="s" variant="flat" addon={<Languages />} aria-label={label}>
              {words.name}
            </Button>
          )
        }
      />
      <Menu.Popup align="start" side="bottom">
        <Menu.RadioGroup
          label={words.language}
          value={language}
          onValueChange={(next: unknown) => {
            if (isLanguage(next)) onChoose(next);
          }}
        >
          {LANGUAGES.map((one) => (
            <Menu.RadioItem key={one} value={one} closeOnClick>
              <span lang={one}>{WORDS[one].name}</span>
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
      </Menu.Popup>
    </Menu>
  );
}
