"use client";

import { InstallApp } from "@/components/pwa/InstallApp";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/** Chip "Cài album thành app" trên trang album: biểu tượng là logo studio, mở thẳng vào album */
export function AlbumAppButton({ icon, studio }: { icon: string; studio: string }) {
  const tr = useTr();
  return (
    <InstallApp
      brand={{
        name: tr("album này", "this album"),
        icon,
        note: tr(
          `Album sẽ nằm trên màn hình chính với biểu tượng của ${studio}, bấm là mở thẳng album, không cần tìm lại link Zalo.`,
          `The album sits on your home screen with the ${studio} icon and opens straight away, no need to find the Zalo link again.`,
        ),
      }}
      render={(open) => (
        <button type="button" onClick={open} className="whitespace-nowrap rounded-md bg-white px-3 py-1 text-stone-700 ring-1 ring-stone-200 hover:text-stone-900">
          <Icon name="install" /> {tr("Cài album thành app", "Install album as an app")}
        </button>
      )}
    />
  );
}
