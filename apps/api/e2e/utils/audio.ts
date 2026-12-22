/** Whether the buffer starts with an MPEG frame sync or an ID3 tag. */
export function isMp3Audio(audio: Buffer): boolean {
  return (
    (audio[0] === 0xff && (audio[1]! & 0xe0) === 0xe0) || audio.subarray(0, 3).toString() === 'ID3'
  );
}
