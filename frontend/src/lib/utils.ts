import { createCn } from "cn/config";

/**
 * Class joining + Tailwind conflict resolution. It must know the Stitch type scale (index.css), otherwise
 * "text-label-md" looks like a colour and is dropped next to "text-muted-foreground".
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display-lg",
            "display-sm",
            "headline-lg",
            "headline-md",
            "title-md",
            "body-lg",
            "body-md",
            "label-lg",
            "label-md",
            "label-sm",
            "mono-md",
            "mono-sm",
          ],
        },
      ],
    },
  },
});
