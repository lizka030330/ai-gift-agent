# Оцінка пошуку — експеримент D13 (фрагменти 600/150/100, 833 фрагменти; не впроваджено)

Прогін: 2026-12-02T21:30:56.479Z · індекс `google:gemini-embedding-2@768` · запитів із must_cite: 26

| Варіант | recall@5 |
|---|---|
| Гібрид (BM25 + вектор, RRF k=60) | 1.000 (26) |
| Лише BM25 | 1.000 (26) |
| Лише вектор | 0.923 (24) |

| id | must_cite | гібрид | BM25 | вектор |
|---|---|---|---|---|
| q-01 | christmas | ✓ | ✓ | ✓ |
| q-02 | st-nicholas | ✓ | ✓ | ✓ |
| q-03 | santa-claus | ✓ | ✓ | ✓ |
| q-04 | st-nicholas-day | ✓ | ✓ | ✓ |
| q-05 | st-nicholas-day | ✓ | ✓ | ✓ |
| q-06 | st-nicholas-day | ✓ | ✓ | ✓ |
| q-07 | hanukkah | ✓ | ✓ | ✓ |
| q-08 | eid-al-adha | ✓ | ✓ | ✓ |
| q-09 | wedding-anniversary | ✓ | ✓ | ✓ |
| q-10 | wedding-anniversary | ✓ | ✓ | ✓ |
| q-11 | wedding-anniversary | ✓ | ✓ | ✓ |
| q-12 | pysanka | ✓ | ✓ | ✓ |
| q-13 | pysanka | ✓ | ✓ | ✓ |
| q-14 | potlatch | ✓ | ✓ | ✓ |
| q-15 | valentines-day | ✓ | ✓ | ✓ |
| q-16 | valentines-day | ✓ | ✓ | ✓ |
| q-17 | st-nicholas, santa-claus | ✓ | ✓ | ✗ |
| q-18 | diwali, chinese-new-year | ✓ | ✓ | ✓ |
| q-19 | birthday | ✓ | ✓ | ✓ |
| q-20 | korovai | ✓ | ✓ | ✓ |
| a-01 | valentines-day | ✓ | ✓ | ✓ |
| a-02 | hanukkah | ✓ | ✓ | ✓ |
| a-03 | wedding-anniversary | ✓ | ✓ | ✓ |
| a-04 | diwali | ✓ | ✓ | ✓ |
| a-05 | st-nicholas-day | ✓ | ✓ | ✓ |
| a-06 | new-year | ✓ | ✓ | ✗ |
