import gameVersion from "../version.json";

export const ABOUT_YOUTUBE_HANDLE = "@RafaelDatsch";
export const ABOUT_YOUTUBE_URL = "https://www.youtube.com/@RafaelDatsch";

export const ABOUT_FANGAME_NOTICE =
  "Until the Last Warrior (UTLW) é um fangame gratuito e independente, desenvolvido por Rafael e feito por fãs para fins de entretenimento e aprendizado, sem fins lucrativos. Não é um jogo oficial e não possui afiliação com as empresas e criadores das obras homenageadas. Os personagens, nomes e marcas pertencem aos seus respectivos titulares.";

export const ABOUT_LICENSE_DISCLAIMER =
  "Este aviso apenas esclarece a natureza não oficial do projeto e não equivale a uma licença, permissão ou autorização sobre obras, marcas ou materiais de terceiros.";

export interface AboutSection {
  id: string;
  heading: string;
  headingColor: string;
  paragraphs: readonly string[];
}

export function getAboutVersionLabel(): string {
  return `V${gameVersion.major}.${gameVersion.minor}`;
}

export function getAboutSections(): readonly AboutSection[] {
  const version = getAboutVersionLabel();
  return [
    {
      id: "fangame-notice",
      heading: "AVISO DE FANGAME",
      headingColor: "#ffd54a",
      paragraphs: [ABOUT_FANGAME_NOTICE, ABOUT_LICENSE_DISCLAIMER],
    },
    {
      id: "project-overview",
      heading: "SOBRE O PROJETO",
      headingColor: "#60a5fa",
      paragraphs: [
        `Versão atual: ${version}. O UTLW está em evolução contínua, recebendo ajustes de jogabilidade, novos modos, melhorias de desempenho para PC e celular e atualizações de interface.`,
        "Modos disponíveis: História, Arcade, Torneio, Treinamento, 1v1 Local, PvP Online e Criador de Personagens.",
        `Novidades e desenvolvimento podem ser acompanhados no canal oficial do criador no YouTube: ${ABOUT_YOUTUBE_HANDLE}.`,
      ],
    },
    {
      id: "credits-tech",
      heading: "CRÉDITOS E TECNOLOGIAS",
      headingColor: "#6ee7b7",
      paragraphs: [
        `Desenvolvimento e direção do projeto: Rafael (${ABOUT_YOUTUBE_HANDLE}).`,
        "Tecnologias principais verificadas no repositório: Phaser 3, React, TypeScript, Vite, Tailwind CSS, Socket.IO e Express.",
        "Todas as obras, personagens, nomes e marcas homenageadas permanecem de titularidade exclusiva de seus respectivos proprietários.",
      ],
    },
  ];
}
