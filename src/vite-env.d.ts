/// <reference types="vite/client" />

declare module "*.jpg" {
  const value: string;
  export default value;
}

declare module "*.png" {
  const value: string;
  export default value;
}

declare module "*.svg" {
  const value: string;
  export default value;
}

declare module "mammoth" {
  const mammoth: any;
  export default mammoth;
}

declare module "pdfjs-dist/build/pdf.mjs" {
  const pdfjs: any;
  export * from "pdfjs-dist/types/src/pdf";
  export default pdfjs;
}

declare module "pdfjs-dist/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: any;
}

