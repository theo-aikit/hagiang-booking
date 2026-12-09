export type Direction = 'outbound' | 'return'

export const roomSku = (roomTypeId: number | string) => `room:${roomTypeId}`
export const busSku = (routeId: number | string, cabinKind: string, direction: Direction) =>
  `bus:${routeId}:${cabinKind}:${direction}`
