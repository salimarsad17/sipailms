/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import heroStudentsImg from "../../assets/images/pai_game_hero_students_1795864420372.jpg";
import adventureMapImg from "../../assets/images/pai_game_adventure_map_1795864421033.jpg";
import cardQuizWheelImg from "../../assets/images/pai_card_quiz_wheel_1795864421689.jpg";
import cardMemoryCrosswordImg from "../../assets/images/pai_card_memory_crossword_1795864421692.jpg";
import cardDragDropAdventureImg from "../../assets/images/pai_card_dragdrop_adventure_1795864422755.jpg";
import { PaiGameType } from "../../types/paiGame";

export const PAI_GAME_ASSETS = {
  heroStudents: heroStudentsImg,
  adventureMap: adventureMapImg,
  cardQuizWheel: cardQuizWheelImg,
  cardMemoryCrossword: cardMemoryCrosswordImg,
  cardDragDropAdventure: cardDragDropAdventureImg
};

export function getPaiGameCardImage(mode: PaiGameType): string {
  switch (mode) {
    case "quiz_challenge":
    case "wheel_of_islam":
      return cardQuizWheelImg;
    case "crossword":
    case "memory_card":
      return cardMemoryCrosswordImg;
    case "drag_drop":
      return cardDragDropAdventureImg;
    case "islamic_adventure":
      return adventureMapImg;
    default:
      return cardQuizWheelImg;
  }
}
