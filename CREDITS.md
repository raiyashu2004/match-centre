# Sources and reuse

Match Centre is an independent football analysis project. Club names and crests identify the fixture. The clubs, competition and data providers have not endorsed the analysis.

## Data

<img src="assets/statsbomb.png" alt="StatsBomb" width="160" />

- [StatsBomb Open Data](https://github.com/statsbomb/open-data) supplies lineups, events, shot freeze frames and xG for La Liga match 267569. The model uses earlier games from the [training manifest](data/cohort.json). The attribution mark is from the provider’s [Open Data specification](https://github.com/statsbomb/open-data/blob/master/doc/StatsBomb%20Open%20Data%20Specification%20v1.1.pdf). Keep StatsBomb attribution and its logo with any shared analysis. See the repository’s terms and [media pack](https://statsbomb.com/media-pack/).
- [SoccerNet SN-Labels](https://huggingface.co/datasets/SoccerNet/SN-Labels) supplies event and camera annotations for Real Madrid v Barcelona on 23 April 2017. See [SoccerNet](https://www.soccer-net.org/) for research terms, access and citations.
- [LaLiga video on YouTube](https://www.youtube.com/watch?v=xMSzST7WTgI) is the reference for external video links and the preview sample study. Links are approximate. This release includes derived counts and boxes. No match video, preview sheets or gated SoccerNet footage is distributed.

## Visuals and dependencies

- [Bernabéu photograph by Elemaki](https://commons.wikimedia.org/wiki/File:Bernabeu_en_un_Madrid-Atleti.JPG) under [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/). The image is illustrative and shows a different match. The cropped and tinted presentation of the photograph carries the same licence.
- [Real Madrid crest](https://en.wikipedia.org/wiki/File:Real_Madrid_CF.svg) and [Barcelona crest](https://en.wikipedia.org/wiki/File:FC_Barcelona_(crest).svg) belong to their respective rights holders.
- [Inter](assets/INTER-OFL.txt) and [Barlow Condensed](assets/BARLOW-OFL.txt) are distributed with their SIL Open Font License notices.
- Optional computer vision uses [Ultralytics](https://github.com/ultralytics/ultralytics), BoT-SORT and OpenCV. Review their own terms before distributing a derivative service or weights.
- Statistical work uses NumPy, pandas and [scikit-learn](https://scikit-learn.org/). Their packages are installed separately.

## Reuse

External datasets, brand marks, the photograph, the report and third-party software each retain their own terms. Check those terms before public redistribution. Where necessary, remove or replace restricted files and link to their providers. Remember that the generated HTML embeds assets, the report and processed data. The project contains no permission to redistribute the match broadcast or gated material.
