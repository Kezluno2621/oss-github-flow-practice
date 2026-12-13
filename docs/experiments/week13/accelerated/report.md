# Week 13 accelerated LLM simulation

Isolated Chromium and local HTTP functions. Virtual days are labels; timestamps record actual execution.

- Visits: 78
- Browser calculation HTTP responses: 77
- Direct API HTTP results: 422 DIVIDE_BY_ZERO, 200, 422 DIVIDE_BY_ZERO, 200
- Cross-week return A/B: 100.0% / 100.0%
- Closing thresholds: copy true, completion true, errors true

| Period | Arm | Exposed | Starts | Complete | Error | Incomplete | Median ms | Copy | History | LLM rating (n) | Revisit |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Week 1 | A | 5 | 19 | 89.5% | 10.5% | 0 | 23 | 0.0% | 20.0% | 4.2 (5) | 100.0% |
| Week 1 | B | 5 | 24 | 87.5% | 8.3% | 1 | 24 | 80.0% | 20.0% | 4 (5) | 100.0% |
| Week 2 | A | 5 | 17 | 100.0% | 0.0% | 0 | 21 | 0.0% | 80.0% | 4.2 (5) | 100.0% |
| Week 2 | B | 5 | 23 | 95.7% | 4.3% | 0 | 24 | 80.0% | 60.0% | 4 (5) | 100.0% |
| Total | A | 5 | 36 | 94.4% | 5.6% | 0 | 22 | 0.0% | 80.0% | 4.2 (10) | 100.0% |
| Total | B | 5 | 47 | 91.5% | 6.4% | 1 | 24 | 80.0% | 60.0% | 4 (10) | 100.0% |

Revisit is two or more visits within a period divided by unique exposed personas. Week 1 → Week 2 return counts Week 1 personas with any Week 2 visit. Ratings are LLM role judgments. The 14-day/live sample criteria are not satisfied by simulated data.
