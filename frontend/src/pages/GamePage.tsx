import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link, useSearchParams, useNavigate, NavigateFunction } from "react-router-dom";

import GuessInput from "../components/GuessInput";
import GuessHistory from "../components/GuessHistory";
import LineupBoard from "../components/LineupBoard";
import MatchHeader from "../components/MatchHeader";
import GameHeader from "../components/GameHeader";
import { GridIcon, PitchIcon } from "../assets/icons";
import { parseCategoryParam } from "../config/categories";
import { addPlayed, clearPlayed, removeLegacyRecord } from "../utils/playedRecord";
import { Match, Player } from "../types/football";
import { isGameFinished, resolveGuess } from "../utils/guessResolver";
import { useFeedback } from "../hooks/useFeedback";
import { useMatchLoader } from "../hooks/useMatchLoader";

/**
 */
export interface Guess {
  guess: string;
  result: "correct" | "wrong";
  display: string;
}

// Key-value pair for hints
type HintsUsed = Record<string, boolean>;

// How long each guess message stays in the input placeholder
const ALREADY_FEEDBACK_MS = 1500;
const AMBIGUOUS_FEEDBACK_MS = 3000;

// Styling shared by the centred status panels (warm-up, errors, victory, unknown category)
const statusCardClass =
  "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center w-[min(90vw,500px)] max-h-[500px] py-8 px-10 text-center text-slate-200 bg-black/25 border-l border-white/10 rounded-xl box-border";

const statusButtonClass =
  "py-2 px-4 bg-[#2e7d32] hover:bg-[#1b5e20] text-white rounded-md border-0 cursor-pointer font-medium transition-colors";

/**
 * The Game Page component, containing:
 *            - The header (game name + return to Home Page button)
 *            - A left container (two side-by-side pitches)
 *            - A right container (a list of masked and guessed names and the input form)
 */
const GamePage: React.FC = () => {
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [hintsUsed, setHintsUsed] = useState<HintsUsed>({});
  const [resigned, setResigned] = useState<boolean>(false);
  const [mobileView, setMobileView] = useState<'lineups' | 'history'>('lineups');
  const feedback = useFeedback();
  const { state: loadState, load, retry } = useMatchLoader();
  const navigate: NavigateFunction = useNavigate();

  const match = loadState.status === "ready" ? loadState.match : null;

  // Slugs of the players credited in this game
  const credited = new Set(guesses.map((g) => g.guess));

  // The game ends on resignation, or when every player in the match is credited
  const isFinished = match !== null && isGameFinished(resigned, credited, match.lineups);

  // Resigning reveals the uncredited players and finishes the game
  const handleResign = () => setResigned(true);

  // Extract category parameter from the URL
  const [searchParams] = useSearchParams();
  const category = searchParams.get("category");

  // Played records are kept per category. `label` is null for All Matches.
  const parsedCategory = parseCategoryParam(category);
  const label = parsedCategory.ok ? parsedCategory.label : null;

  // Remove the legacy shared record once on Game Page load
  useEffect(() => {
    removeLegacyRecord();
  }, []);

  // Records each loaded match once. The ref stops a re-run in the same render
  // from recording a match under a category it was not loaded for.
  const recordedMatchRef = useRef<Match | null>(null);
  useEffect(() => {
    if (loadState.status !== "ready" || recordedMatchRef.current === loadState.match) return;
    recordedMatchRef.current = loadState.match;
    addPlayed(label, loadState.match.id);
  }, [loadState, label]);

  // Clears the game state and requests a new match for the current category
  const startGame = useCallback(() => {
    setGuesses([]);
    setHintsUsed({});
    setResigned(false);
    load(category);
  }, [category, load]);

  // Replay Category clears only this category's played record, then starts a new load
  const replayCategory = () => {
    clearPlayed(label);
    startGame();
  };

  // Start a game on mount and whenever the category changes
  useEffect(() => {
    startGame();
  }, [startGame]);

  // Adds a credited player to the guess list. Wrong guesses are not stored.
  const addCredit = (slug: string, player: Player) => {
    const fullName = `${player.firstName} ${player.lastName}`;

    setGuesses((prev) =>
      prev.some((g) => g.guess === slug)
        ? prev
        : [...prev, { guess: slug, result: "correct", display: fullName }]
    );
  };

  // Resolves the typed guess against the match. Returns true to keep the typed text.
  const handleGuessSubmission = (guess: string): boolean => {
    if (!match || isFinished)
      return false;

    const resolution = resolveGuess(guess, match.lineups, credited);

    if (resolution.kind === "credit") {
      const entry = match.lineups.find((l) => l.player.slug === resolution.slug);
      if (entry)
        addCredit(entry.player.slug, entry.player);
      return false;
    }

    if (resolution.kind === "already") {
      feedback.show("Already guessed", ALREADY_FEEDBACK_MS);
      return false;
    }

    if (resolution.kind === "ambiguous") {
      feedback.show("Several players share that name. Add a first name.", AMBIGUOUS_FEEDBACK_MS);
      return true;
    }

    return false;
  };

  // Using a hint wll reveal several letters from the mask of a player
  const handleHint = () => {
    if (!match || isFinished)
      return;

    const availablePlayers = match.lineups.filter((p) => {
      const slug = p.player.slug;
      const alreadyGuessed = guesses.some((g) => g.guess === slug);
      const alreadyHinted = hintsUsed[slug];

      return !alreadyGuessed && !alreadyHinted;
    });

    if (!availablePlayers.length)
      return;

    const randomPlayer = availablePlayers[Math.floor(Math.random() * availablePlayers.length)];

    if (randomPlayer) {
      setHintsUsed((prev) => ({
        ...prev,
        [randomPlayer.player.slug]: true,
      }));
    }
  };

  // Warm-up screen while the match request is pending
  if (loadState.status === "loading")
    return (
      <div className={statusCardClass}>
        <div className="text-5xl animate-spin">
          <div>⚽</div>
        </div>
        <h2 className="mt-4 text-2xl text-sky-400 animate-pulse font-bold">The players are warming up...</h2>
        <p className="text-slate-400 text-sm mt-1">Prepare your football knowledge for kickoff time!</p>
      </div>
    );

  // Victory screen when the player has finished every game in the selected category
  if (loadState.status === "exhausted")
    return (
      <div className={statusCardClass}>
        <h2 className="mt-4 text-2xl text-sky-400 animate-pulse font-bold">Category Conquered!</h2>
        <p className="text-slate-400 text-sm my-3">You have played all available games in this category!</p>
        <div className="flex justify-center gap-12 mt-4">
          <button type="button" className={statusButtonClass} onClick={replayCategory}>
            Replay Category
          </button>
          <button type="button" className={statusButtonClass} onClick={() => navigate("/")}>
            Back to Main Menu
          </button>
        </div>
      </div>
    );

  // Connection error, with a retry
  if (loadState.status === "network-error")
    return (
      <div className={statusCardClass}>
        <h2 className="mt-4 text-2xl text-sky-400 font-bold">Connection lost</h2>
        <p className="text-slate-400 text-sm my-3">
          We could not reach the server. Check your connection and try again.
        </p>
        <div className="flex justify-center mt-4">
          <button type="button" className={statusButtonClass} onClick={retry}>
            Retry
          </button>
        </div>
      </div>
    );

  // Server error, with a retry
  if (loadState.status === "server-error")
    return (
      <div className={statusCardClass}>
        <h2 className="mt-4 text-2xl text-sky-400 font-bold">Something went wrong</h2>
        <p className="text-slate-400 text-sm my-3">The server could not return a match. Please try again.</p>
        <div className="flex justify-center mt-4">
          <button type="button" className={statusButtonClass} onClick={retry}>
            Retry
          </button>
        </div>
      </div>
    );

  // The category parameter is not one of the categories on the home page
  if (loadState.status === "unknown-category")
    return (
      <div className={statusCardClass}>
        <h2 className="mt-4 text-2xl text-sky-400 font-bold">Unknown category</h2>
        <p className="text-slate-400 text-sm my-3">This category does not exist.</p>
        <Link to="/" className="text-lime-200 underline mt-4">
          Back to Home
        </Link>
      </div>
    );

  if (!match) return null;

  const homeLineup = match.lineups.filter((p) => p.team === match.homeTeam);
  const awayLineup = match.lineups.filter((p) => p.team === match.awayTeam);

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#0b1d0b] to-[#123d12] flex flex-col">
      <GameHeader onRestart={startGame} />

      <MatchHeader match={match} />

      {/* Mobile view toggle */}
      <button
        type="button"
        className="lg:hidden mx-auto my-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-black/40 border border-white/10 text-teal-200 text-lg"
        onClick={() => setMobileView(mobileView === "lineups" ? "history" : "lineups")}
      >
        {mobileView === "lineups" ? (
          <>
            <GridIcon /> Grid View
          </>
        ) : (
          <>
            <PitchIcon /> Pitch View
          </>
        )}
      </button>

      {/* Main Game Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_350px] gap-10 max-w-[1400px] w-full mx-auto py-5 px-5">
        {/* Left Side: Pitches Container */}
        <div
          className={`flex flex-col items-center gap-[30px] w-full ${mobileView !== "lineups" ? "hidden lg:flex" : "flex"}`}
        >
          <div className="flex justify-center gap-14 max-w-[1100px] w-full flex-wrap [&_h2]:bg-black/25 [&_h2]:border-l [&_h2]:border-white/10 [&_h2]:rounded-xl">
            <LineupBoard
              lineup={homeLineup}
              guesses={guesses}
              isFinished={isFinished}
              primaryColour={match.homePrimaryColour}
              secondaryColour={match.homeSecondaryColour}
            />

            <LineupBoard
              lineup={awayLineup}
              guesses={guesses}
              isFinished={isFinished}
              primaryColour={match.awayPrimaryColour}
              secondaryColour={match.awaySecondaryColour}
            />
          </div>
        </div>

        {/* Right Side: History Panel */}
        <div
          className={`min-h-[600px] bg-black/25 border-l border-white/10 rounded-xl sticky top-5 flex flex-col p-5 gap-[15px] h-full max-h-[calc(100vh-180px)] overflow-y-auto ${
            mobileView !== "history" ? "hidden lg:flex" : "flex"
          }`}
        >
          <GuessHistory
            homeLineup={homeLineup}
            awayLineup={awayLineup}
            guesses={guesses}
            hintsUsed={hintsUsed}
            isFinished={isFinished}
          />
        </div>

        {/* Input Bar */}
        <div className="sticky bottom-0 z-30 w-full bg-[#0b1d0b]/95 backdrop-blur-md border-t border-white/10 p-3 flex justify-center pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <GuessInput
            onGuess={handleGuessSubmission}
            onHint={handleHint}
            isFinished={isFinished}
            onResign={handleResign}
            feedback={feedback.message}
          />
        </div>
      </div>
    </div>
  );
};

export default GamePage;
