import React, { forwardRef } from 'react';

type IconNodeElement = [tag: string, attrs: Record<string, string | number>];

export interface LucideProps extends React.SVGProps<SVGSVGElement> {
  size?: string | number;
  color?: string;
  strokeWidth?: string | number;
  absoluteStrokeWidth?: boolean;
}

export type LucideIcon = React.ForwardRefExoticComponent<
  LucideProps & React.RefAttributes<SVGSVGElement>
>;

function createLucideIcon(iconName: string, iconNode: IconNodeElement[]): LucideIcon {
  const Component = forwardRef<SVGSVGElement, LucideProps>(
    (
      {
        color = 'currentColor',
        size = 24,
        strokeWidth = 2,
        absoluteStrokeWidth = false,
        className = '',
        children,
        ...rest
      },
      ref
    ) => {
      const computedStroke = absoluteStrokeWidth
        ? (Number(strokeWidth) * 24) / Number(size)
        : strokeWidth;
      const hasLabel =
        Boolean(rest['aria-label']) ||
        Boolean(rest['aria-labelledby']) ||
        Boolean((rest as Record<string, unknown>).title);

      return React.createElement(
        'svg',
        {
          ref,
          xmlns: 'http://www.w3.org/2000/svg',
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: color,
          strokeWidth: computedStroke,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          className: ['lucide', 'lucide-' + iconName, className].filter(Boolean).join(' '),
          ...(!children && !hasLabel ? { 'aria-hidden': 'true' } : {}),
          ...rest,
        },
        [
          ...iconNode.map(([tag, attrs], idx) => React.createElement(tag, { ...attrs, key: attrs.key ?? idx })),
          ...(Array.isArray(children) ? children : children ? [children] : []),
        ]
      );
    }
  );
  Component.displayName = iconName;
  return Component;
}

export const AlertCircle = createLucideIcon("circle-alert", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["line", { x1: "12", x2: "12", y1: "8", y2: "12", key: "1pkeuh" }], ["line", { x1: "12", x2: "12.01", y1: "16", y2: "16", key: "4dfq90" }] ] as IconNodeElement[]);
export const AlertTriangle = createLucideIcon("triangle-alert", [ [ "path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", key: "wmoenq" } ], ["path", { d: "M12 9v4", key: "juzpu7" }], ["path", { d: "M12 17h.01", key: "p32p05" }] ] as IconNodeElement[]);
export const ArrowDown = createLucideIcon("arrow-down", [ ["path", { d: "M12 5v14", key: "s699le" }], ["path", { d: "m19 12-7 7-7-7", key: "1idqje" }] ] as IconNodeElement[]);
export const ArrowDownLeft = createLucideIcon("arrow-down-left", [ ["path", { d: "M17 7 7 17", key: "15tmo1" }], ["path", { d: "M17 17H7V7", key: "1org7z" }] ] as IconNodeElement[]);
export const ArrowLeft = createLucideIcon("arrow-left", [ ["path", { d: "m12 19-7-7 7-7", key: "1l729n" }], ["path", { d: "M19 12H5", key: "x3x0zl" }] ] as IconNodeElement[]);
export const ArrowRight = createLucideIcon("arrow-right", [ ["path", { d: "M5 12h14", key: "1ays0h" }], ["path", { d: "m12 5 7 7-7 7", key: "xquz4c" }] ] as IconNodeElement[]);
export const ArrowUpRight = createLucideIcon("arrow-up-right", [ ["path", { d: "M7 7h10v10", key: "1tivn9" }], ["path", { d: "M7 17 17 7", key: "1vkiza" }] ] as IconNodeElement[]);
export const Award = createLucideIcon("award", [ [ "path", { d: "m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526", key: "1yiouv" } ], ["circle", { cx: "12", cy: "8", r: "6", key: "1vp47v" }] ] as IconNodeElement[]);
export const BarChart3 = createLucideIcon("chart-column", [ ["path", { d: "M3 3v16a2 2 0 0 0 2 2h16", key: "c24i48" }], ["path", { d: "M18 17V9", key: "2bz60n" }], ["path", { d: "M13 17V5", key: "1frdt8" }], ["path", { d: "M8 17v-3", key: "17ska0" }] ] as IconNodeElement[]);
export const Bell = createLucideIcon("bell", [ ["path", { d: "M10.268 21a2 2 0 0 0 3.464 0", key: "vwvbt9" }], [ "path", { d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326", key: "11g9vi" } ] ] as IconNodeElement[]);
export const BookOpen = createLucideIcon("book-open", [ ["path", { d: "M12 7v14", key: "1akyts" }], [ "path", { d: "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z", key: "ruj8y" } ] ] as IconNodeElement[]);
export const Bot = createLucideIcon("bot", [ ["path", { d: "M12 8V4H8", key: "hb8ula" }], ["rect", { width: "16", height: "12", x: "4", y: "8", rx: "2", key: "enze0r" }], ["path", { d: "M2 14h2", key: "vft8re" }], ["path", { d: "M20 14h2", key: "4cs60a" }], ["path", { d: "M15 13v2", key: "1xurst" }], ["path", { d: "M9 13v2", key: "rq6x2g" }] ] as IconNodeElement[]);
export const Brain = createLucideIcon("brain", [ ["path", { d: "M12 18V5", key: "adv99a" }], ["path", { d: "M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4", key: "1e3is1" }], ["path", { d: "M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5", key: "1gqd8o" }], ["path", { d: "M17.997 5.125a4 4 0 0 1 2.526 5.77", key: "iwvgf7" }], ["path", { d: "M18 18a4 4 0 0 0 2-7.464", key: "efp6ie" }], ["path", { d: "M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517", key: "1gq6am" }], ["path", { d: "M6 18a4 4 0 0 1-2-7.464", key: "k1g0md" }], ["path", { d: "M6.003 5.125a4 4 0 0 0-2.526 5.77", key: "q97ue3" }] ] as IconNodeElement[]);
export const Briefcase = createLucideIcon("briefcase", [ ["path", { d: "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16", key: "jecpp" }], ["rect", { width: "20", height: "14", x: "2", y: "6", rx: "2", key: "i6l2r4" }] ] as IconNodeElement[]);
export const Calendar = createLucideIcon("calendar", [ ["path", { d: "M8 2v4", key: "1cmpym" }], ["path", { d: "M16 2v4", key: "4m81vk" }], ["rect", { width: "18", height: "18", x: "3", y: "4", rx: "2", key: "1hopcy" }], ["path", { d: "M3 10h18", key: "8toen8" }] ] as IconNodeElement[]);
export const CalendarClock = createLucideIcon("calendar-clock", [ ["path", { d: "M16 14v2.2l1.6 1", key: "fo4ql5" }], ["path", { d: "M16 2v4", key: "4m81vk" }], ["path", { d: "M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5", key: "1osxxc" }], ["path", { d: "M3 10h5", key: "r794hk" }], ["path", { d: "M8 2v4", key: "1cmpym" }], ["circle", { cx: "16", cy: "16", r: "6", key: "qoo3c4" }] ] as IconNodeElement[]);
export const Captions = createLucideIcon("captions", [ ["rect", { width: "18", height: "14", x: "3", y: "5", rx: "2", ry: "2", key: "12ruh7" }], ["path", { d: "M7 15h4M15 15h2M7 11h2M13 11h4", key: "1ueiar" }] ] as IconNodeElement[]);
export const Check = createLucideIcon("check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]] as IconNodeElement[]);
export const CheckCircle2 = createLucideIcon("circle-check", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }] ] as IconNodeElement[]);
export const CheckSquare = createLucideIcon("square-check-big", [ [ "path", { d: "M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344", key: "2acyp4" } ], ["path", { d: "m9 11 3 3L22 4", key: "1pflzl" }] ] as IconNodeElement[]);
export const ChevronDown = createLucideIcon("chevron-down", [["path", { d: "m6 9 6 6 6-6", key: "qrunsl" }]] as IconNodeElement[]);
export const ChevronLeft = createLucideIcon("chevron-left", [["path", { d: "m15 18-6-6 6-6", key: "1wnfg3" }]] as IconNodeElement[]);
export const ChevronRight = createLucideIcon("chevron-right", [["path", { d: "m9 18 6-6-6-6", key: "mthhwq" }]] as IconNodeElement[]);
export const ChevronUp = createLucideIcon("chevron-up", [["path", { d: "m18 15-6-6-6 6", key: "153udz" }]] as IconNodeElement[]);
export const Circle = createLucideIcon("circle", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }]] as IconNodeElement[]);
export const Clock = createLucideIcon("clock", [ ["path", { d: "M12 6v6l4 2", key: "mmk7yg" }], ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }] ] as IconNodeElement[]);
export const Code2 = createLucideIcon("code-xml", [ ["path", { d: "m18 16 4-4-4-4", key: "1inbqp" }], ["path", { d: "m6 8-4 4 4 4", key: "15zrgr" }], ["path", { d: "m14.5 4-5 16", key: "e7oirm" }] ] as IconNodeElement[]);
export const Coins = createLucideIcon("coins", [ ["circle", { cx: "8", cy: "8", r: "6", key: "3yglwk" }], ["path", { d: "M18.09 10.37A6 6 0 1 1 10.34 18", key: "t5s6rm" }], ["path", { d: "M7 6h1v4", key: "1obek4" }], ["path", { d: "m16.71 13.88.7.71-2.82 2.82", key: "1rbuyh" }] ] as IconNodeElement[]);
export const Compass = createLucideIcon("compass", [ [ "path", { d: "m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z", key: "9ktpf1" } ], ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }] ] as IconNodeElement[]);
export const Copy = createLucideIcon("copy", [ ["rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2", key: "17jyea" }], ["path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2", key: "zix9uf" }] ] as IconNodeElement[]);
export const Cpu = createLucideIcon("cpu", [ ["path", { d: "M12 20v2", key: "1lh1kg" }], ["path", { d: "M12 2v2", key: "tus03m" }], ["path", { d: "M17 20v2", key: "1rnc9c" }], ["path", { d: "M17 2v2", key: "11trls" }], ["path", { d: "M2 12h2", key: "1t8f8n" }], ["path", { d: "M2 17h2", key: "7oei6x" }], ["path", { d: "M2 7h2", key: "asdhe0" }], ["path", { d: "M20 12h2", key: "1q8mjw" }], ["path", { d: "M20 17h2", key: "1fpfkl" }], ["path", { d: "M20 7h2", key: "1o8tra" }], ["path", { d: "M7 20v2", key: "4gnj0m" }], ["path", { d: "M7 2v2", key: "1i4yhu" }], ["rect", { x: "4", y: "4", width: "16", height: "16", rx: "2", key: "1vbyd7" }], ["rect", { x: "8", y: "8", width: "8", height: "8", rx: "1", key: "z9xiuo" }] ] as IconNodeElement[]);
export const Crown = createLucideIcon("crown", [ [ "path", { d: "M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z", key: "1vdc57" } ], ["path", { d: "M5 21h14", key: "11awu3" }] ] as IconNodeElement[]);
export const Database = createLucideIcon("database", [ ["ellipse", { cx: "12", cy: "5", rx: "9", ry: "3", key: "msslwz" }], ["path", { d: "M3 5V19A9 3 0 0 0 21 19V5", key: "1wlel7" }], ["path", { d: "M3 12A9 3 0 0 0 21 12", key: "mv7ke4" }] ] as IconNodeElement[]);
export const Dumbbell = createLucideIcon("dumbbell", [ [ "path", { d: "M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z", key: "9m4mmf" } ], ["path", { d: "m2.5 21.5 1.4-1.4", key: "17g3f0" }], ["path", { d: "m20.1 3.9 1.4-1.4", key: "1qn309" }], [ "path", { d: "M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z", key: "1t2c92" } ], ["path", { d: "m9.6 14.4 4.8-4.8", key: "6umqxw" }] ] as IconNodeElement[]);
export const ExternalLink = createLucideIcon("external-link", [ ["path", { d: "M15 3h6v6", key: "1q9fwt" }], ["path", { d: "M10 14 21 3", key: "gplh6r" }], ["path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6", key: "a6xqqp" }] ] as IconNodeElement[]);
export const Eye = createLucideIcon("eye", [ [ "path", { d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0", key: "1nclc0" } ], ["circle", { cx: "12", cy: "12", r: "3", key: "1v7zrd" }] ] as IconNodeElement[]);
export const EyeOff = createLucideIcon("eye-off", [ [ "path", { d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49", key: "ct8e1f" } ], ["path", { d: "M14.084 14.158a3 3 0 0 1-4.242-4.242", key: "151rxh" }], [ "path", { d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143", key: "13bj9a" } ], ["path", { d: "m2 2 20 20", key: "1ooewy" }] ] as IconNodeElement[]);
export const FileText = createLucideIcon("file-text", [ ["path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", key: "1rqfz7" }], ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4", key: "tnqrlb" }], ["path", { d: "M10 9H8", key: "b1mrlr" }], ["path", { d: "M16 13H8", key: "t4e002" }], ["path", { d: "M16 17H8", key: "z1uh3a" }] ] as IconNodeElement[]);
export const Flame = createLucideIcon("flame", [ [ "path", { d: "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4", key: "1slcih" } ] ] as IconNodeElement[]);
export const Folder = createLucideIcon("folder", [ [ "path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z", key: "1kt360" } ] ] as IconNodeElement[]);
export const Gem = createLucideIcon("gem", [ ["path", { d: "M10.5 3 8 9l4 13 4-13-2.5-6", key: "b3dvk1" }], [ "path", { d: "M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z", key: "7w4byz" } ], ["path", { d: "M2 9h20", key: "16fsjt" }] ] as IconNodeElement[]);
export const Gift = createLucideIcon("gift", [ ["rect", { x: "3", y: "8", width: "18", height: "4", rx: "1", key: "bkv52" }], ["path", { d: "M12 8v13", key: "1c76mn" }], ["path", { d: "M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7", key: "6wjy6b" }], [ "path", { d: "M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5", key: "1ihvrl" } ] ] as IconNodeElement[]);
export const GitBranch = createLucideIcon("git-branch", [ ["line", { x1: "6", x2: "6", y1: "3", y2: "15", key: "17qcm7" }], ["circle", { cx: "18", cy: "6", r: "3", key: "1h7g24" }], ["circle", { cx: "6", cy: "18", r: "3", key: "fqmcym" }], ["path", { d: "M18 9a9 9 0 0 1-9 9", key: "n2h4wq" }] ] as IconNodeElement[]);
export const GitFork = createLucideIcon("git-fork", [ ["circle", { cx: "12", cy: "18", r: "3", key: "1mpf1b" }], ["circle", { cx: "6", cy: "6", r: "3", key: "1lh9wr" }], ["circle", { cx: "18", cy: "6", r: "3", key: "1h7g24" }], ["path", { d: "M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9", key: "1uq4wg" }], ["path", { d: "M12 12v3", key: "158kv8" }] ] as IconNodeElement[]);
export const Globe = createLucideIcon("globe", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20", key: "13o1zl" }], ["path", { d: "M2 12h20", key: "9i4pu4" }] ] as IconNodeElement[]);
export const GraduationCap = createLucideIcon("graduation-cap", [ [ "path", { d: "M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z", key: "j76jl0" } ], ["path", { d: "M22 10v6", key: "1lu8f3" }], ["path", { d: "M6 12.5V16a6 3 0 0 0 12 0v-3.5", key: "1r8lef" }] ] as IconNodeElement[]);
export const HelpCircle = createLucideIcon("circle-question-mark", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3", key: "1u773s" }], ["path", { d: "M12 17h.01", key: "p32p05" }] ] as IconNodeElement[]);
export const Home = createLucideIcon("house", [ ["path", { d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8", key: "5wwlr5" }], [ "path", { d: "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", key: "r6nss1" } ] ] as IconNodeElement[]);
export const Image = createLucideIcon("image", [ ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", ry: "2", key: "1m3agn" }], ["circle", { cx: "9", cy: "9", r: "2", key: "af1f0g" }], ["path", { d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21", key: "1xmnt7" }] ] as IconNodeElement[]);
export const Info = createLucideIcon("info", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "M12 16v-4", key: "1dtifu" }], ["path", { d: "M12 8h.01", key: "e9boi3" }] ] as IconNodeElement[]);
export const Languages = createLucideIcon("languages", [ ["path", { d: "m5 8 6 6", key: "1wu5hv" }], ["path", { d: "m4 14 6-6 2-3", key: "1k1g8d" }], ["path", { d: "M2 5h12", key: "or177f" }], ["path", { d: "M7 2h1", key: "1t2jsx" }], ["path", { d: "m22 22-5-10-5 10", key: "don7ne" }], ["path", { d: "M14 18h6", key: "1m8k6r" }] ] as IconNodeElement[]);
export const Layers = createLucideIcon("layers", [ [ "path", { d: "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z", key: "zw3jo" } ], [ "path", { d: "M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12", key: "1wduqc" } ], [ "path", { d: "M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17", key: "kqbvx6" } ] ] as IconNodeElement[]);
export const LayoutGrid = createLucideIcon("layout-grid", [ ["rect", { width: "7", height: "7", x: "3", y: "3", rx: "1", key: "1g98yp" }], ["rect", { width: "7", height: "7", x: "14", y: "3", rx: "1", key: "6d4xhi" }], ["rect", { width: "7", height: "7", x: "14", y: "14", rx: "1", key: "nxv5o0" }], ["rect", { width: "7", height: "7", x: "3", y: "14", rx: "1", key: "1bb6yr" }] ] as IconNodeElement[]);
export const LayoutPanelTop = createLucideIcon("layout-panel-top", [ ["rect", { width: "18", height: "7", x: "3", y: "3", rx: "1", key: "f1a2em" }], ["rect", { width: "7", height: "7", x: "3", y: "14", rx: "1", key: "1bb6yr" }], ["rect", { width: "7", height: "7", x: "14", y: "14", rx: "1", key: "nxv5o0" }] ] as IconNodeElement[]);
export const Lightbulb = createLucideIcon("lightbulb", [ [ "path", { d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5", key: "1gvzjb" } ], ["path", { d: "M9 18h6", key: "x1upvd" }], ["path", { d: "M10 22h4", key: "ceow96" }] ] as IconNodeElement[]);
export const Link2 = createLucideIcon("link-2", [ ["path", { d: "M9 17H7A5 5 0 0 1 7 7h2", key: "8i5ue5" }], ["path", { d: "M15 7h2a5 5 0 1 1 0 10h-2", key: "1b9ql8" }], ["line", { x1: "8", x2: "16", y1: "12", y2: "12", key: "1jonct" }] ] as IconNodeElement[]);
export const ListChecks = createLucideIcon("list-checks", [ ["path", { d: "M13 5h8", key: "a7qcls" }], ["path", { d: "M13 12h8", key: "h98zly" }], ["path", { d: "M13 19h8", key: "c3s6r1" }], ["path", { d: "m3 17 2 2 4-4", key: "1jhpwq" }], ["path", { d: "m3 7 2 2 4-4", key: "1obspn" }] ] as IconNodeElement[]);
export const ListOrdered = createLucideIcon("list-ordered", [ ["path", { d: "M11 5h10", key: "1cz7ny" }], ["path", { d: "M11 12h10", key: "1438ji" }], ["path", { d: "M11 19h10", key: "11t30w" }], ["path", { d: "M4 4h1v5", key: "10yrso" }], ["path", { d: "M4 9h2", key: "r1h2o0" }], ["path", { d: "M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02", key: "xtkcd5" }] ] as IconNodeElement[]);
export const Loader2 = createLucideIcon("loader-circle", [["path", { d: "M21 12a9 9 0 1 1-6.219-8.56", key: "13zald" }]] as IconNodeElement[]);
export const Lock = createLucideIcon("lock", [ ["rect", { width: "18", height: "11", x: "3", y: "11", rx: "2", ry: "2", key: "1w4ew1" }], ["path", { d: "M7 11V7a5 5 0 0 1 10 0v4", key: "fwvmzm" }] ] as IconNodeElement[]);
export const LogIn = createLucideIcon("log-in", [ ["path", { d: "m10 17 5-5-5-5", key: "1bsop3" }], ["path", { d: "M15 12H3", key: "6jk70r" }], ["path", { d: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4", key: "u53s6r" }] ] as IconNodeElement[]);
export const LogOut = createLucideIcon("log-out", [ ["path", { d: "m16 17 5-5-5-5", key: "1bji2h" }], ["path", { d: "M21 12H9", key: "dn1m92" }], ["path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", key: "1uf3rs" }] ] as IconNodeElement[]);
export const Mail = createLucideIcon("mail", [ ["path", { d: "m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7", key: "132q7q" }], ["rect", { x: "2", y: "4", width: "20", height: "16", rx: "2", key: "izxlao" }] ] as IconNodeElement[]);
export const Maximize2 = createLucideIcon("maximize-2", [ ["path", { d: "M15 3h6v6", key: "1q9fwt" }], ["path", { d: "m21 3-7 7", key: "1l2asr" }], ["path", { d: "m3 21 7-7", key: "tjx5ai" }], ["path", { d: "M9 21H3v-6", key: "wtvkvv" }] ] as IconNodeElement[]);
export const Menu = createLucideIcon("menu", [ ["path", { d: "M4 5h16", key: "1tepv9" }], ["path", { d: "M4 12h16", key: "1lakjw" }], ["path", { d: "M4 19h16", key: "1djgab" }] ] as IconNodeElement[]);
export const MessageSquare = createLucideIcon("message-square", [ [ "path", { d: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z", key: "18887p" } ] ] as IconNodeElement[]);
export const MessageSquareText = createLucideIcon("message-square-text", [ [ "path", { d: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z", key: "18887p" } ], ["path", { d: "M7 11h10", key: "1twpyw" }], ["path", { d: "M7 15h6", key: "d9of3u" }], ["path", { d: "M7 7h8", key: "af5zfr" }] ] as IconNodeElement[]);
export const Mic = createLucideIcon("mic", [ ["path", { d: "M12 19v3", key: "npa21l" }], ["path", { d: "M19 10v2a7 7 0 0 1-14 0v-2", key: "1vc78b" }], ["rect", { x: "9", y: "2", width: "6", height: "13", rx: "3", key: "s6n7sd" }] ] as IconNodeElement[]);
export const MicOff = createLucideIcon("mic-off", [ ["path", { d: "M12 19v3", key: "npa21l" }], ["path", { d: "M15 9.34V5a3 3 0 0 0-5.68-1.33", key: "1gzdoj" }], ["path", { d: "M16.95 16.95A7 7 0 0 1 5 12v-2", key: "cqa7eg" }], ["path", { d: "M18.89 13.23A7 7 0 0 0 19 12v-2", key: "16hl24" }], ["path", { d: "m2 2 20 20", key: "1ooewy" }], ["path", { d: "M9 9v3a3 3 0 0 0 5.12 2.12", key: "r2i35w" }] ] as IconNodeElement[]);
export const Minimize2 = createLucideIcon("minimize-2", [ ["path", { d: "m14 10 7-7", key: "oa77jy" }], ["path", { d: "M20 10h-6V4", key: "mjg0md" }], ["path", { d: "m3 21 7-7", key: "tjx5ai" }], ["path", { d: "M4 14h6v6", key: "rmj7iw" }] ] as IconNodeElement[]);
export const MoreHorizontal = createLucideIcon("ellipsis", [ ["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }], ["circle", { cx: "19", cy: "12", r: "1", key: "1wjl8i" }], ["circle", { cx: "5", cy: "12", r: "1", key: "1pcz8c" }] ] as IconNodeElement[]);
export const Network = createLucideIcon("network", [ ["rect", { x: "16", y: "16", width: "6", height: "6", rx: "1", key: "4q2zg0" }], ["rect", { x: "2", y: "16", width: "6", height: "6", rx: "1", key: "8cvhb9" }], ["rect", { x: "9", y: "2", width: "6", height: "6", rx: "1", key: "1egb70" }], ["path", { d: "M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3", key: "1jsf9p" }], ["path", { d: "M12 12V8", key: "2874zd" }] ] as IconNodeElement[]);
export const Pause = createLucideIcon("pause", [ ["rect", { x: "14", y: "3", width: "5", height: "18", rx: "1", key: "kaeet6" }], ["rect", { x: "5", y: "3", width: "5", height: "18", rx: "1", key: "1wsw3u" }] ] as IconNodeElement[]);
export const Phone = createLucideIcon("phone", [ [ "path", { d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z", key: "foiqr5" } ] ] as IconNodeElement[]);
export const PhoneOff = createLucideIcon("phone-off", [ [ "path", { d: "M10.1 13.9a14 14 0 0 0 3.732 2.668 1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2 18 18 0 0 1-12.728-5.272", key: "1w216a" } ], [ "path", { d: "M22 2 2 22", key: "y4kqgn" } ], [ "path", { d: "M4.76 13.582A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 .244.473", key: "194gwe" } ] ] as IconNodeElement[]);
export const Pickaxe = createLucideIcon("pickaxe", [ ["path", { d: "m14 13-8.381 8.38a1 1 0 0 1-3.001-3L11 9.999", key: "1lw9ds" }], [ "path", { d: "M15.973 4.027A13 13 0 0 0 5.902 2.373c-1.398.342-1.092 2.158.277 2.601a19.9 19.9 0 0 1 5.822 3.024", key: "ffj4ej" } ], [ "path", { d: "M16.001 11.999a19.9 19.9 0 0 1 3.024 5.824c.444 1.369 2.26 1.676 2.603.278A13 13 0 0 0 20 8.069", key: "8tj4zw" } ], [ "path", { d: "M18.352 3.352a1.205 1.205 0 0 0-1.704 0l-5.296 5.296a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l5.296-5.296a1.205 1.205 0 0 0 0-1.704z", key: "hh6h97" } ] ] as IconNodeElement[]);
export const PieChart = createLucideIcon("chart-pie", [ [ "path", { d: "M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z", key: "pzmjnu" } ], ["path", { d: "M21.21 15.89A10 10 0 1 1 8 2.83", key: "k2fpak" }] ] as IconNodeElement[]);
export const Play = createLucideIcon("play", [ [ "path", { d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z", key: "10ikf1" } ] ] as IconNodeElement[]);
export const Plus = createLucideIcon("plus", [ ["path", { d: "M5 12h14", key: "1ays0h" }], ["path", { d: "M12 5v14", key: "s699le" }] ] as IconNodeElement[]);
export const PlusCircle = createLucideIcon("circle-plus", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "M8 12h8", key: "1wcyev" }], ["path", { d: "M12 8v8", key: "napkw2" }] ] as IconNodeElement[]);
export const Radar = createLucideIcon("radar", [ ["path", { d: "M19.07 4.93A10 10 0 0 0 6.99 3.34", key: "z3du51" }], ["path", { d: "M4 6h.01", key: "oypzma" }], ["path", { d: "M2.29 9.62A10 10 0 1 0 21.31 8.35", key: "qzzz0" }], ["path", { d: "M16.24 7.76A6 6 0 1 0 8.23 16.67", key: "1yjesh" }], ["path", { d: "M12 18h.01", key: "mhygvu" }], ["path", { d: "M17.99 11.66A6 6 0 0 1 15.77 16.67", key: "1u2y91" }], ["circle", { cx: "12", cy: "12", r: "2", key: "1c9p78" }], ["path", { d: "m13.41 10.59 5.66-5.66", key: "mhq4k0" }] ] as IconNodeElement[]);
export const Rocket = createLucideIcon("rocket", [ [ "path", { d: "M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z", key: "m3kijz" } ], [ "path", { d: "m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z", key: "1fmvmk" } ], ["path", { d: "M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0", key: "1f8sc4" }], ["path", { d: "M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5", key: "qeys4" }] ] as IconNodeElement[]);
export const RotateCcw = createLucideIcon("rotate-ccw", [ ["path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", key: "1357e3" }], ["path", { d: "M3 3v5h5", key: "1xhq8a" }] ] as IconNodeElement[]);
export const Search = createLucideIcon("search", [ ["path", { d: "m21 21-4.34-4.34", key: "14j7rj" }], ["circle", { cx: "11", cy: "11", r: "8", key: "4ej97u" }] ] as IconNodeElement[]);
export const Send = createLucideIcon("send", [ [ "path", { d: "M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z", key: "1ffxy3" } ], ["path", { d: "m21.854 2.147-10.94 10.939", key: "12cjpa" }] ] as IconNodeElement[]);
export const Server = createLucideIcon("server", [ ["rect", { width: "20", height: "8", x: "2", y: "2", rx: "2", ry: "2", key: "ngkwjq" }], ["rect", { width: "20", height: "8", x: "2", y: "14", rx: "2", ry: "2", key: "iecqi9" }], ["line", { x1: "6", x2: "6.01", y1: "6", y2: "6", key: "16zg32" }], ["line", { x1: "6", x2: "6.01", y1: "18", y2: "18", key: "nzw8ys" }] ] as IconNodeElement[]);
export const Share2 = createLucideIcon("share-2", [ ["circle", { cx: "18", cy: "5", r: "3", key: "gq8acd" }], ["circle", { cx: "6", cy: "12", r: "3", key: "w7nqdw" }], ["circle", { cx: "18", cy: "19", r: "3", key: "1xt0gg" }], ["line", { x1: "8.59", x2: "15.42", y1: "13.51", y2: "17.49", key: "47mynk" }], ["line", { x1: "15.41", x2: "8.59", y1: "6.51", y2: "10.49", key: "1n3mei" }] ] as IconNodeElement[]);
export const ShieldCheck = createLucideIcon("shield-check", [ [ "path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z", key: "oel41y" } ], ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }] ] as IconNodeElement[]);
export const SlidersHorizontal = createLucideIcon("sliders-horizontal", [ ["path", { d: "M10 5H3", key: "1qgfaw" }], ["path", { d: "M12 19H3", key: "yhmn1j" }], ["path", { d: "M14 3v4", key: "1sua03" }], ["path", { d: "M16 17v4", key: "1q0r14" }], ["path", { d: "M21 12h-9", key: "1o4lsq" }], ["path", { d: "M21 19h-5", key: "1rlt1p" }], ["path", { d: "M21 5h-7", key: "1oszz2" }], ["path", { d: "M8 10v4", key: "tgpxqk" }], ["path", { d: "M8 12H3", key: "a7s4jb" }] ] as IconNodeElement[]);
export const Sparkles = createLucideIcon("sparkles", [ [ "path", { d: "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z", key: "1s2grr" } ], ["path", { d: "M20 2v4", key: "1rf3ol" }], ["path", { d: "M22 4h-4", key: "gwowj6" }], ["circle", { cx: "4", cy: "20", r: "2", key: "6kqj1y" }] ] as IconNodeElement[]);
export const Square = createLucideIcon("square", [ ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", key: "afitv7" }] ] as IconNodeElement[]);
export const Star = createLucideIcon("star", [ [ "path", { d: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z", key: "r04s7s" } ] ] as IconNodeElement[]);
export const Table2 = createLucideIcon("table-2", [ [ "path", { d: "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18", key: "gugj83" } ] ] as IconNodeElement[]);
export const Target = createLucideIcon("target", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["circle", { cx: "12", cy: "12", r: "6", key: "1vlfrh" }], ["circle", { cx: "12", cy: "12", r: "2", key: "1c9p78" }] ] as IconNodeElement[]);
export const Trash2 = createLucideIcon("trash-2", [ ["path", { d: "M10 11v6", key: "nco0om" }], ["path", { d: "M14 11v6", key: "outv1u" }], ["path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", key: "miytrc" }], ["path", { d: "M3 6h18", key: "d0wm0j" }], ["path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", key: "e791ji" }] ] as IconNodeElement[]);
export const TrendingUp = createLucideIcon("trending-up", [ ["path", { d: "M16 7h6v6", key: "box55l" }], ["path", { d: "m22 7-8.5 8.5-5-5L2 17", key: "1t1m79" }] ] as IconNodeElement[]);
export const Trophy = createLucideIcon("trophy", [ ["path", { d: "M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978", key: "1n3hpd" }], ["path", { d: "M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978", key: "rfe1zi" }], ["path", { d: "M18 9h1.5a1 1 0 0 0 0-5H18", key: "7xy6bh" }], ["path", { d: "M4 22h16", key: "57wxv0" }], ["path", { d: "M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z", key: "1mhfuq" }], ["path", { d: "M6 9H4.5a1 1 0 0 1 0-5H6", key: "tex48p" }] ] as IconNodeElement[]);
export const Tv = createLucideIcon("tv", [ ["path", { d: "m17 2-5 5-5-5", key: "16satq" }], ["rect", { width: "20", height: "15", x: "2", y: "7", rx: "2", key: "1e6viu" }] ] as IconNodeElement[]);
export const User = createLucideIcon("user", [ ["path", { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2", key: "975kel" }], ["circle", { cx: "12", cy: "7", r: "4", key: "17ys0d" }] ] as IconNodeElement[]);
export const Video = createLucideIcon("video", [ [ "path", { d: "m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5", key: "ftymec" } ], ["rect", { x: "2", y: "6", width: "14", height: "12", rx: "2", key: "158x01" }] ] as IconNodeElement[]);
export const Volume2 = createLucideIcon("volume-2", [ [ "path", { d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z", key: "uqj9uw" } ], ["path", { d: "M16 9a5 5 0 0 1 0 6", key: "1q6k2b" }], ["path", { d: "M19.364 18.364a9 9 0 0 0 0-12.728", key: "ijwkga" }] ] as IconNodeElement[]);
export const VolumeX = createLucideIcon("volume-x", [ [ "path", { d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z", key: "uqj9uw" } ], ["line", { x1: "22", x2: "16", y1: "9", y2: "15", key: "1ewh16" }], ["line", { x1: "16", x2: "22", y1: "9", y2: "15", key: "5ykzw1" }] ] as IconNodeElement[]);
export const Wallet = createLucideIcon("wallet", [ [ "path", { d: "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1", key: "18etb6" } ], ["path", { d: "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4", key: "xoc0q4" }] ] as IconNodeElement[]);
export const Wrench = createLucideIcon("wrench", [ [ "path", { d: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z", key: "1ngwbx" } ] ] as IconNodeElement[]);
export const X = createLucideIcon("x", [ ["path", { d: "M18 6 6 18", key: "1bl5f8" }], ["path", { d: "m6 6 12 12", key: "d8bk6v" }] ] as IconNodeElement[]);
export const XCircle = createLucideIcon("circle-x", [ ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "m15 9-6 6", key: "1uzhvr" }], ["path", { d: "m9 9 6 6", key: "z0biqf" }] ] as IconNodeElement[]);
export const Zap = createLucideIcon("zap", [ [ "path", { d: "M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z", key: "1xq2db" } ] ] as IconNodeElement[]);
