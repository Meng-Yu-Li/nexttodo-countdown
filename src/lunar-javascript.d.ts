// lunar-javascript 没有带类型，这里只声明用到的部分。
declare module "lunar-javascript" {
  interface SolarDate {
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getXingZuo(): string;
    getLunar(): LunarDate;
    toYmd(): string;
  }
  interface LunarDate {
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getMonthInChinese(): string;
    getDayInChinese(): string;
    getYearShengXiao(): string;
    getSolar(): SolarDate;
  }
  export const Solar: {
    fromYmd(year: number, month: number, day: number): SolarDate;
    fromDate(date: Date): SolarDate;
  };
  export const Lunar: {
    fromYmd(year: number, month: number, day: number): LunarDate;
  };
}
