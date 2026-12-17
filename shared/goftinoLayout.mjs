// Coordinates of the visible screen, including keyboard and browser zoom/pan.
export function chatViewport(width,height,visualViewport){
  return {
    width:Math.max(1,Math.floor(visualViewport?.width ?? width)),
    height:Math.max(1,Math.floor(visualViewport?.height ?? height)),
    left:Math.max(0,Math.floor(visualViewport?.offsetLeft ?? 0)),
    top:Math.max(0,Math.floor(visualViewport?.offsetTop ?? 0)),
  };
}
