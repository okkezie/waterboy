export interface CliOptions {
  input?: string;
  text?: string;
  output?: string;
  opacity: number;
  color: string;
  fontSize: number;
  fontWeight: string;
  warnOverwrite: boolean;
  position: string;
}

export interface WatermarkConfig extends CliOptions {
  width?: number;
  height?: number;
}

export interface ImageBitmap {
  data: Buffer;
  width: number;
  height: number;
}
