# Requirements Document

## Introduction

EvoLab is a browser-based artificial life and neuroevolution laboratory. Users observe a real-time 2D ecosystem in which digital organisms, each controlled by a small neural network, search for food, spend energy, reproduce with mutated copies of their network weights, and die. Selection pressure emerges from energy, reproduction, and death. No organism behavior is scripted. Users act as experimenters: they start a world through Genesis, change environmental conditions through God Mode, inspect individual organisms in the Brain Inspector, review population statistics in an analytics dashboard, and compare conditions in reproducible, seeded experiments.

EvoLab runs entirely client-side using React, TypeScript, Vite, HTML5 Canvas, and Recharts. The neural network and genetic algorithm are implemented directly in TypeScript. Tests use Vitest and fast-check. No backend, authentication, or external AI API is used.

EvoLab is built for a hackathon by a solo developer on a tight deadline. The priorities are reliability, visual impact, genuine neuroevolution, and a compelling three-minute demo. Scope is divided into three tiers. Tiers 1 and 2 together form the hackathon deliverable. Tier 3 is optional and is built only after Tiers 1 and 2 are complete and tested.

Honesty principle: EvoLab shows measurable adaptation, such as rising average energy, longer lifespans, and more efficient foraging. The UI and documentation describe these as "adaptive behavior" or "evolved behavior". They do not claim consciousness, understanding, or general intelligence. Adaptation is not guaranteed in a short demo, and the UI does not claim that it will occur.

## Delivery Priority and Vertical Slice

- **Tier 1, Playable Core**: Requirements 1 to 14. This tier is the vertical slice. It contains the engine, PRNG, Brain, Genome and mutation, energy, reproduction and death, Intervention_Log, Canvas Renderer, Simulation_Controls, seed display, basic Genesis, Brain_Inspector, basic analytics, God_Mode essentials, calibration, and core tests.
- **Tier 2, Competition Differentiators**: Requirements 15 to 22. This tier contains polished Genesis, Preset_Environments, controlled experiment mode, Evolution_Showdown, Disaster polish, visual polish, the About panel, the README, the demo script, and the simplified Hall_of_Fame with reseeding.
- **Tier 3, Optional Stretch**: Requirements 23 to 29. This tier contains Snapshot import and export, Genome JSON export and import, sexual reproduction and species clustering, lineage tree and replay UI, terrain zones, drawn Obstacles, Web Worker execution, and CSV export.

Build order:

1. A working vertical slice MUST be complete and tested before any Tier 2 work starts. The slice consists of a seeded World rendering on the Canvas, neural-controlled Organisms that eat, reproduce, and die, and working Simulation_Controls.
2. Tier 2 work MUST be complete before any Tier 3 work starts.
3. Within Tier 2, the recommended order is Preset_Environments, polished Genesis, controlled experiment mode, Evolution_Showdown, and then Hall_of_Fame.
4. No Tier 1 or Tier 2 requirement depends on a Tier 3 feature.
5. All Tier 3 features are optional and SHALL NOT delay deployment or submission. Tier 3 work starts only after Tier 1 and Tier 2 are complete, the production build works, the README is done, and the app is deployed or deployable as static files. Every Tier 3 feature can be dropped without affecting the deliverable.

## Scope Freeze

The feature scope is frozen after this revision of the requirements. New ideas go to a post-submission backlog and are not added to scope.

## Three-Minute Demo Flow

This section is informative. It describes the intended presentation path and does not script any simulation outcome.

1. Genesis: choose a Preset_Environment and a Seed, then watch the seeding sequence start the World.
2. Watch Organisms forage, reproduce, and die.
3. Select an Organism and inspect its Brain in the Brain_Inspector.
4. Apply a God_Mode change, for example the Scarcity preset or a Disaster.
5. Open the Analytics_Dashboard and review the trends that were measured.
6. Run the Evolution_Showdown with the demo configuration, or open its precomputed or short result.
7. Reseed a new population from a Hall_of_Fame entry.

## Glossary

- **EvoLab**: The complete web application.
- **Tier**: A delivery grouping of requirements: Tier 1 (Playable Core), Tier 2 (Competition Differentiators), or Tier 3 (Optional Stretch).
- **Simulation_Engine**: The module that advances the world state by fixed time steps. It has no dependency on React or the DOM.
- **World**: The bounded 2D arena containing organisms, food items, obstacles, and predators.
- **Organism**: An autonomous digital creature with a position, heading, energy, age, genome, and brain.
- **Predator**: An autonomous entity that moves through the World and removes energy from Organisms on contact.
- **Food_Item**: A consumable object in the World that gives energy to the Organism that consumes it.
- **Obstacle**: A static region of the World that Organisms and Predators cannot enter.
- **Tick**: One fixed-duration simulation step of the Simulation_Engine.
- **Tick_Rate**: The number of Ticks that represent one second of simulated time at 1x speed. The default is 30 Ticks per second.
- **Brain**: The feedforward neural network of an Organism, implemented in TypeScript.
- **Sensor_Input_Vector**: The ordered numeric values given to the Brain on each Tick.
- **Action_Output_Vector**: The ordered numeric values produced by the Brain on each Tick.
- **Genome**: The inheritable data of an Organism. It contains the Brain weights and biases and the Genetic_Traits.
- **Genetic_Traits**: Inheritable numeric traits of an Organism, namely body size, maximum speed, and sensor range.
- **Mutation_Rate**: The probability that each Genome value is perturbed during reproduction.
- **Mutation_Strength**: The standard deviation of the Gaussian perturbation applied to a mutated Genome value.
- **Energy**: A non-negative numeric resource of an Organism. An Organism dies when its Energy reaches zero.
- **Reproduction_Weight**: A documented constant, 100 Ticks per offspring by default, that converts offspring count into Fitness units.
- **Fitness**: A reporting-only metric of an Organism, defined as its age in Ticks at death plus its offspring count multiplied by the Reproduction_Weight. Fitness is never used to select parents.
- **Energy_Gained**: The total Energy an Organism has actually credited from Food_Items during its life, after the maximum Energy cap is applied.
- **Energy_Spent**: The total Energy an Organism has deducted for metabolism during its life, covering the base cost, movement cost, and size cost. It excludes the reproduction cost and Predator damage.
- **Foods_Consumed**: The number of Food_Items an Organism has consumed during its life.
- **Foraging_Efficiency**: The ratio of Energy_Gained to Energy_Spent for an Organism. It is 0 when Energy_Spent is 0.
- **Lineage**: The chain of ancestors of an Organism, identified by Organism IDs and generation numbers.
- **Generation_Number**: The number of reproduction events between an Organism and the initial population. Initial Organisms have Generation_Number 0.
- **PRNG**: A seeded pseudo-random number generator. EvoLab uses it for all simulation randomness.
- **Seed**: An unsigned 32-bit integer that initializes the PRNG streams.
- **World_Stream**: The PRNG stream derived from the Seed that drives initial placement, Food_Item spawning, Predator behavior, and Disaster draws.
- **Genome_Stream**: The PRNG stream derived from the Seed that generates initial Genomes. It is independent of all mutation settings.
- **Mutation_Stream**: The PRNG stream derived from the Seed that drives all mutation draws. It is separate from the World_Stream and the Genome_Stream.
- **Condition**: A named set of World parameter values used by an experiment or Preset_Environment, such as food spawn rate, food maximum, Temperature, Mutation_Rate, Mutation_Strength, and predator count.
- **Preset_Environment**: A named Condition provided by EvoLab. The presets are Balanced Ecosystem, Scarcity, Predator Pressure, and Extreme Heat.
- **Genesis**: The flow in which the user initializes a population, chooses a Seed and optionally a Preset_Environment, and watches the World start.
- **Genesis_Settings**: The user-chosen inputs of Genesis: initial Organism count, Preset_Environment, and Seed.
- **Intervention**: A user-initiated change applied to the World during a run: a God_Mode parameter change, a predator count change, or a Disaster.
- **Intervention_Log**: The ordered record, kept by the Simulation_Engine, of every Intervention with its type, parameters, and the exact Tick at which it was applied.
- **Disaster**: A one-time user-triggered event that changes the World state, such as a Famine, a Plague, or a Meteor Strike.
- **Temperature**: A World parameter that scales the Energy cost of Organism metabolism.
- **God_Mode**: The control panel through which the user changes environmental parameters and triggers Disasters.
- **Brain_Inspector**: The panel that shows details of the selected Organism.
- **Analytics_Dashboard**: The panel that shows time-series charts and summary statistics, rendered with Recharts.
- **Metrics_Sampler**: The module that records population statistics at a fixed Tick interval.
- **Experiment_Runner**: The module that runs one or more simulation runs headlessly with specified conditions and Seeds.
- **Run**: A single headless simulation with one Condition, one Seed, and a fixed Tick count.
- **Evolution_Showdown**: A preset experiment that compares a mutation-enabled Condition against a mutation-disabled Condition (Mutation_Rate 0) with identical initial populations, Seeds, and environment.
- **Demo_Showdown**: A short configuration of the Evolution_Showdown intended for live demonstration.
- **Hall_of_Fame**: A list of the top 5 Organisms ranked by Fitness, retained with their Genomes, for display and reseeding.
- **Reseed**: The act of creating a new World whose initial population consists of mutated variants of a selected Hall_of_Fame Genome.
- **Calibration_Targets**: Documented, measurable targets, stated in Ticks, for the Balanced Ecosystem defaults. A headless Vitest test verifies them over fixed Seeds.
- **Simulation_Controls**: The UI controls for pause, resume, reset, and simulation speed.
- **Renderer**: The module that draws the World on an HTML5 Canvas.
- **Snapshot**: (Tier 3) A serialized JSON representation of the full World state, the Seed, and the PRNG state.

## Requirements

Requirements 1 to 14 are Tier 1 (Playable Core). Requirements 15 to 22 are Tier 2 (Competition Differentiators). Requirements 23 to 29 are Tier 3 (Optional Stretch).

### Requirement 1: Real-Time 2D Ecosystem (Tier 1)

**User Story:** As a user, I want a live 2D world with organisms, food, and obstacles, so that I can watch an ecosystem run.

#### Acceptance Criteria

1. WHEN EvoLab starts a World, THE Simulation_Engine SHALL create the World with a configurable initial Organism count, Food_Item count, and Obstacle count.
2. THE Simulation_Engine SHALL default to 60 initial Organisms, 120 Food_Items, and 8 Obstacles.
3. THE Renderer SHALL draw the World, all Organisms, all Food_Items, all Obstacles, and all Predators on an HTML5 Canvas on every animation frame.
4. WHILE the simulation is running, THE Simulation_Engine SHALL spawn new Food_Items at a rate set by the food spawn rate parameter, at positions drawn from the World_Stream.
5. WHILE the simulation is running, THE Simulation_Engine SHALL cap the number of Food_Items at a configurable maximum.
6. WHEN an Organism or Predator would move into an Obstacle, THE Simulation_Engine SHALL keep the entity outside the Obstacle boundary.
7. WHEN an Organism reaches a World boundary, THE Simulation_Engine SHALL keep the Organism inside the World bounds.
8. THE Simulation_Engine SHALL cap the Organism population at a configurable maximum, with a default of 400.
9. WHILE the Organism count is 400 or below on a reference desktop browser, THE Renderer SHALL sustain at least 30 frames per second at 1x simulation speed.

### Requirement 2: Organism Neural Control (Tier 1)

**User Story:** As a user, I want each organism controlled by its own small neural network, so that behavior comes from the organism's brain and not from scripted rules.

#### Acceptance Criteria

1. THE Brain SHALL be a feedforward neural network with one input layer, one hidden layer, and one output layer, implemented in TypeScript without external machine learning libraries.
2. THE Simulation_Engine SHALL build the Sensor_Input_Vector of each Organism on every Tick. It SHALL contain the following values, each normalized to the range -1 to 1 or 0 to 1:
   1. the distance to the nearest Food_Item within sensor range
   2. the relative angle to that Food_Item
   3. the distance to the nearest Obstacle within sensor range
   4. the relative angle to that Obstacle
   5. the distance to the nearest Predator within sensor range
   6. the relative angle to that Predator
   7. the current Energy as a fraction of maximum Energy
   8. a constant bias input
3. WHEN no target of a given kind is within sensor range, THE Simulation_Engine SHALL set the distance input for that kind to its maximum value and the angle input to 0.
4. THE Brain SHALL produce an Action_Output_Vector with a turn value and a thrust value, each in the range -1 to 1.
5. THE Simulation_Engine SHALL derive Organism heading change and speed solely from the Action_Output_Vector, scaled by the maximum speed and a maximum turn rate.
6. THE Simulation_Engine SHALL contain no rule that steers an Organism toward Food_Items, away from Obstacles, or away from Predators outside of the Brain output.
7. WHEN the same Brain weights and the same Sensor_Input_Vector are given, THE Brain SHALL produce the same Action_Output_Vector.
8. THE Brain SHALL use the hyperbolic tangent function as the activation function of the hidden and output layers.

### Requirement 3: Energy, Foraging, Reproduction, and Death (Tier 1)

**User Story:** As a user, I want organisms to spend energy, eat, reproduce, and die, so that selection emerges from survival and reproduction.

#### Acceptance Criteria

1. WHILE an Organism is alive, THE Simulation_Engine SHALL subtract from the Organism's Energy on every Tick a metabolic cost. The cost SHALL be the sum of a base cost, a movement cost that grows with the Organism's speed, and a size cost.
2. WHEN an Organism touches a Food_Item, THE Simulation_Engine SHALL remove the Food_Item and add its energy value to the Organism's Energy, up to the maximum Energy.
3. WHEN an Organism's Energy reaches or exceeds the reproduction threshold and the Organism's age exceeds the minimum reproduction age, THE Simulation_Engine SHALL create one offspring Organism near the parent and deduct the reproduction cost from the parent's Energy.
4. WHEN an offspring is created, THE Simulation_Engine SHALL give the offspring an initial Energy equal to the reproduction cost multiplied by an energy transfer fraction in the range 0 to 1, and a Generation_Number equal to the parent's Generation_Number plus 1.
5. WHEN an Organism's Energy reaches zero, THE Simulation_Engine SHALL remove the Organism from the World and record its age, offspring count, Fitness, Foods_Consumed, and Foraging_Efficiency.
6. WHEN an Organism's age reaches the maximum lifespan, THE Simulation_Engine SHALL remove the Organism from the World and record its age, offspring count, Fitness, Foods_Consumed, and Foraging_Efficiency.
7. THE Simulation_Engine SHALL choose no parent by Fitness ranking, Hall_of_Fame ranking, tournament, or any other explicit selection step.
8. IF the Organism population reaches zero, THEN THE Simulation_Engine SHALL pause the simulation and report an extinction event in the UI.
9. IF the Organism population is at the population cap, THEN THE Simulation_Engine SHALL defer reproduction until the population is below the cap.

### Requirement 4: Inheritance, Mutation, and Random Streams (Tier 1)

**User Story:** As a user, I want offspring to inherit mutated copies of their parent's brain and traits, so that evolution can act on variation.

#### Acceptance Criteria

1. WHEN an offspring is created, THE Simulation_Engine SHALL copy the parent's Genome to the offspring.
2. WHEN an offspring is created, THE Simulation_Engine SHALL perturb each Genome value independently with probability equal to the Mutation_Rate. The perturbation SHALL be a Gaussian random value with standard deviation equal to the Mutation_Strength, drawn from the Mutation_Stream.
3. THE Simulation_Engine SHALL clamp each mutated Genetic_Trait to its configured minimum and maximum bounds.
4. WHEN the Mutation_Rate is 0, THE Simulation_Engine SHALL produce an offspring Genome identical to the parent Genome.
5. THE Simulation_Engine SHALL maintain a fixed Brain topology across all Organisms in a World for the duration of a Run.
6. THE Simulation_Engine SHALL store in each Organism its parent's ID and its Generation_Number.
7. THE Simulation_Engine SHALL initialize the Genome of each initial Organism with random weights drawn from the Genome_Stream, and SHALL use no pre-trained, hardcoded, or hand-designed Brain weights.
8. THE Simulation_Engine SHALL derive the World_Stream, the Genome_Stream, and the Mutation_Stream deterministically from the Seed.
9. THE Simulation_Engine SHALL generate initial Genomes and initial Organism positions using only the Genome_Stream and the World_Stream, so that the initial population does not depend on Mutation_Rate or Mutation_Strength.
10. FOR ALL Seeds and initial settings, creating a World with Mutation_Rate 0 and creating a World with Mutation_Rate greater than 0 SHALL produce identical World states at Tick 0.

### Requirement 5: Seeded Determinism (Tier 1)

**User Story:** As a researcher, I want identical results from identical seeds, so that experiments are reproducible.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL obtain all randomness from the PRNG streams derived from the Seed.
2. THE Simulation_Engine SHALL NOT call Math.random, Date.now, or performance.now when computing World state.
3. THE Simulation_Engine SHALL advance the World using a fixed Tick duration that is independent of display frame rate and simulation speed.
4. FOR ALL Seeds, Condition values, and Intervention_Logs, running the Simulation_Engine twice with the same Seed, Condition, Intervention_Log, and Tick count SHALL produce identical World states, including identical Organism Genomes and positions.
5. FOR ALL Seeds, running the same Simulation_Engine instance for N Ticks in one batch, or for N Ticks split across any number of pause and resume cycles, SHALL produce identical World states. This property SHALL be verifiable without Snapshots.
6. WHEN the user enters or generates a Seed, THE EvoLab SHALL display the active Seed in the UI.
7. WHEN the user resets the simulation, THE EvoLab SHALL reinitialize the World with the active Seed and the current Genesis_Settings, unless the user selects a new Seed.
8. THE Simulation_Engine SHALL iterate over Organisms and other entities in a stable, deterministic order.
9. THE EvoLab SHALL create a World from a Seed and Genesis_Settings through one initialization function that Genesis, reset, Experiment_Runner, and Reseed all use.

### Requirement 6: Intervention Log and Deterministic Interventions (Tier 1)

**User Story:** As a researcher, I want every parameter change and Disaster recorded with the exact Tick it was applied, so that a run with interventions can be reproduced exactly.

#### Acceptance Criteria

1. WHEN the user makes an Intervention, THE Simulation_Engine SHALL record in the Intervention_Log the Intervention type, its parameters (including position for a Meteor Strike and the new value for a parameter or predator count change), and the Tick at which the Intervention is applied.
2. THE Simulation_Engine SHALL apply each Intervention at the start of the recorded Tick, before any entity update of that Tick, so that the Intervention takes effect on the next Tick to be executed.
3. WHEN an Intervention requires random draws, such as Predator placement or the Organisms removed by a Plague, THE Simulation_Engine SHALL draw from the World_Stream at the start of the recorded Tick.
4. WHEN the simulation is paused and resumed, THE Simulation_Engine SHALL keep the Tick numbers in the Intervention_Log unchanged.
5. THE Simulation_Engine SHALL cover in the Intervention_Log each God_Mode parameter change, each predator count change, each Famine, each Meteor Strike, and each Plague.
6. FOR ALL Seeds, initial settings, and Intervention_Logs, replaying the Seed, initial settings, and Intervention_Log to Tick N SHALL produce a World state identical to the state of the original run at Tick N.
7. FOR ALL Seeds, initial settings, and Intervention sequences, applying Interventions live and applying the same Interventions through the Intervention_Log SHALL produce identical World states.
8. WHEN an experiment Run or Evolution_Showdown Run executes, THE Experiment_Runner SHALL apply no Interventions except those defined by the Condition.
9. WHEN the user resets the simulation, THE Simulation_Engine SHALL start a new empty Intervention_Log.

### Requirement 7: Simulation Controls (Tier 1)

**User Story:** As a user, I want to pause, resume, reset, and change speed, so that I can observe the simulation at my own pace.

#### Acceptance Criteria

1. WHEN the user activates pause, THE Simulation_Controls SHALL stop Tick advancement while the Renderer continues to display the current World.
2. WHEN the user activates resume, THE Simulation_Controls SHALL continue Tick advancement from the paused state.
3. WHEN the user activates reset, THE Simulation_Controls SHALL discard the current World and create a new World through the shared initialization function, and SHALL clear the Analytics_Dashboard history and the Brain_Inspector selection.
4. THE Simulation_Controls SHALL offer simulation speeds of 0.5x, 1x, 2x, 5x, and 10x.
5. WHEN the user changes simulation speed, THE Simulation_Engine SHALL change the number of Ticks run per animation frame and SHALL keep the Tick duration unchanged.
6. WHILE the simulation speed is above 1x, THE Simulation_Engine SHALL limit Tick computation per animation frame to a configurable time budget so that the interface stays responsive.
7. THE Simulation_Controls SHALL display the current state (running or paused), speed, Tick count, and Seed.
8. WHEN the Organism count is 400 or below and the speed is 5x, THE Simulation_Engine SHALL run Ticks at 5 times the Tick_Rate in wall-clock time, or at the highest rate the time budget allows.

### Requirement 8: God Mode Essentials (Tier 1)

**User Story:** As a user, I want to manipulate the environment, so that I can test how conditions change evolution.

#### Acceptance Criteria

1. THE God_Mode SHALL provide controls for food spawn rate, Mutation_Rate, Mutation_Strength, Temperature, and predator count.
2. WHEN the user changes a God_Mode parameter, THE Simulation_Engine SHALL apply the new value starting on the next Tick without restarting the World, and SHALL record the change in the Intervention_Log.
3. THE Simulation_Engine SHALL scale the metabolic cost of every Organism by a factor that is a documented function of Temperature.
4. WHEN the user increases the predator count, THE Simulation_Engine SHALL add Predators at positions drawn from the World_Stream.
5. WHEN the user decreases the predator count, THE Simulation_Engine SHALL remove Predators in a deterministic order.
6. WHEN a Predator contacts an Organism, THE Simulation_Engine SHALL subtract a fixed amount of Energy from the Organism and SHALL start a short Predator cooldown.
7. THE Simulation_Engine SHALL move Predators using a fixed documented rule that pursues the nearest Organism within the Predator's sensor range, and SHALL move them randomly otherwise, drawing from the World_Stream.
8. THE God_Mode SHALL provide the Disaster actions Famine, Meteor Strike, and Plague.
9. WHEN the user triggers Famine, THE Simulation_Engine SHALL remove all current Food_Items and set the food spawn rate to 0 for a configurable duration in Ticks.
10. WHEN the user triggers Meteor Strike at a World position, THE Simulation_Engine SHALL remove all Organisms and Food_Items within a configurable radius of that position.
11. WHEN the user triggers Plague, THE Simulation_Engine SHALL remove a configurable fraction of Organisms chosen using the World_Stream.
12. WHEN a Disaster is triggered, THE EvoLab SHALL record the Disaster type and Tick in the Analytics_Dashboard event log.
13. IF the user enters a God_Mode value outside its allowed range, THEN THE God_Mode SHALL reject the value and keep the previous value.
14. THE God_Mode SHALL show the allowed range of each parameter.
15. THE Simulation_Engine SHALL apply a Mutation_Rate or Mutation_Strength change from God_Mode to reproductions that occur on or after the Tick at which the change is applied.

### Requirement 9: Fitness and Foraging Efficiency (Tier 1)

**User Story:** As a user, I want well-defined fitness and foraging metrics, so that I can measure adaptation without ambiguity.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL compute Fitness as the Organism's age in Ticks at death plus the Organism's offspring count multiplied by the Reproduction_Weight.
2. THE EvoLab SHALL document the Reproduction_Weight value in the README, with a default of 100 Ticks per offspring.
3. THE Simulation_Engine SHALL use Fitness for reporting only, and SHALL NOT use Fitness for parent selection, survival, or any Organism behavior.
4. THE Simulation_Engine SHALL track for each Organism the Energy_Gained, the Energy_Spent, and the Foods_Consumed.
5. THE Simulation_Engine SHALL compute Foraging_Efficiency of an Organism as Energy_Gained divided by Energy_Spent.
6. IF the Energy_Spent of an Organism is 0, THEN THE Simulation_Engine SHALL define the Foraging_Efficiency of the Organism as 0.
7. FOR ALL Organisms, THE Simulation_Engine SHALL produce a Foraging_Efficiency that is non-negative and finite.
8. FOR ALL Organisms that have consumed no Food_Item, THE Simulation_Engine SHALL produce a Foraging_Efficiency of 0.
9. THE Metrics_Sampler SHALL compute population Foraging_Efficiency as the mean over living Organisms and Organisms that died since the previous sample.
10. THE EvoLab SHALL show Foraging_Efficiency and Foods_Consumed in the Brain_Inspector, the Metrics_Sampler samples, the Analytics_Dashboard chart and summary, the Hall_of_Fame, the experiment results table and comparison charts, and the Evolution_Showdown report.
11. THE README SHALL define Fitness, Foraging_Efficiency, Energy_Gained, Energy_Spent, and Foods_Consumed.

### Requirement 10: Brain Inspector (Tier 1)

**User Story:** As a user, I want to select an organism and inspect its brain and traits, so that I can see what evolution has produced.

#### Acceptance Criteria

1. WHEN the user clicks an Organism on the Canvas, THE EvoLab SHALL select the nearest Organism within a click tolerance and show it in the Brain_Inspector.
2. WHILE an Organism is selected, THE Renderer SHALL draw a highlight around that Organism.
3. WHILE an Organism is selected, THE Brain_Inspector SHALL draw the Brain as a node-and-connection diagram. Connection color SHALL indicate weight sign and line width SHALL indicate weight magnitude.
4. WHILE an Organism is selected, THE Brain_Inspector SHALL update node activation levels on every rendered frame to reflect the most recent Sensor_Input_Vector and Action_Output_Vector.
5. WHILE an Organism is selected, THE Brain_Inspector SHALL display the Organism's ID, Energy, age, Generation_Number, offspring count, Foods_Consumed, Foraging_Efficiency, and Genetic_Traits.
6. WHILE an Organism is selected, THE Brain_Inspector SHALL display the Lineage as the list of ancestor IDs and Generation_Numbers back to the initial Organism, or back to the oldest ancestor still stored if the Lineage is truncated.
7. WHEN the selected Organism dies, THE Brain_Inspector SHALL show the final recorded values, mark the Organism as dead, and show its age at death and cause of death.
8. WHEN the user clicks an empty area of the Canvas, THE EvoLab SHALL clear the selection.
9. THE Brain_Inspector SHALL label input and output nodes with the names of the sensor and action values.
10. THE EvoLab SHALL store ancestor records for at least the most recent 50 generations of each living Organism.

### Requirement 11: Basic Analytics (Tier 1)

**User Story:** As a user, I want charts of population and evolutionary trends, so that I can tell whether the population is adapting.

#### Acceptance Criteria

1. THE Metrics_Sampler SHALL record a sample every configurable number of Ticks, with a default of 30 Ticks.
2. THE Metrics_Sampler SHALL record in each sample the Tick, population size, Food_Item count, mean Energy, mean age, mean Foraging_Efficiency, and mean of each Genetic_Trait.
3. THE Metrics_Sampler SHALL record for Organisms that died since the previous sample the mean Fitness and mean lifespan.
   1. IF no Organism died during a sampling interval, THEN THE Metrics_Sampler SHALL record mean Fitness, mean lifespan, and every other death-based mean, including any death-based Foraging_Efficiency, as an explicitly missing value (null) and SHALL NOT record 0.
   2. WHEN a metric value is missing, THE Analytics_Dashboard charts SHALL show a gap or no point for that sample and SHALL NOT draw the value as 0.
   3. WHEN a summary value is missing, THE Analytics_Dashboard SHALL display a "no data" indicator.
   4. THE EvoLab SHALL include a unit test and a fast-check property test that verify missing death-based means are recorded as null and never as 0.
4. THE Metrics_Sampler SHALL record the maximum Generation_Number and the mean Generation_Number of living Organisms in each sample.
5. THE Analytics_Dashboard SHALL render charts with Recharts for population over time, mean Fitness over time, mean lifespan over time, mean Foraging_Efficiency over time, mean Genetic_Traits over time, and maximum Generation_Number over time.
6. THE Analytics_Dashboard SHALL mark each recorded Disaster on the time axis.
7. THE Analytics_Dashboard SHALL display current summary values for population, mean Energy, mean Foraging_Efficiency, maximum Generation_Number, and total births and deaths.
8. THE Metrics_Sampler SHALL retain at most a configurable maximum of 2000 samples, discarding the oldest samples first.
9. WHILE the simulation is paused, THE Analytics_Dashboard SHALL keep displaying the recorded samples.
10. THE Analytics_Dashboard SHALL NOT use the labels "intelligence", "smart", or "learning" for any displayed metric, and SHALL use the labels "adaptation", "mean fitness", "mean lifespan", or "foraging efficiency".

### Requirement 12: Basic Genesis (Tier 1)

**User Story:** As a user, I want a simple start screen, so that I can choose a population size and seed and begin a world.

#### Acceptance Criteria

1. WHEN EvoLab starts for the first time in a session, THE EvoLab SHALL show a basic Genesis form with initial Organism count and Seed inputs.
2. WHEN the user chooses to randomize the Seed, THE EvoLab SHALL generate a Seed from a source outside the Simulation_Engine and SHALL display the Seed before the World starts.
3. WHEN the user confirms Genesis, THE EvoLab SHALL create the World through the shared initialization function and start the simulation.
4. IF the user enters an initial Organism count or Seed outside its allowed range, THEN THE EvoLab SHALL reject the value, name the invalid field, and keep the previous value.
5. THE EvoLab SHALL show the allowed range of each Genesis input.

### Requirement 13: Demo Calibration (Tier 1)

**User Story:** As a presenter, I want default parameters tuned so that reproduction and generations appear within a demo timeframe, so that the demonstration shows evolution in progress without faking it.

#### Acceptance Criteria

1. THE EvoLab SHALL document the Tick_Rate and the Calibration_Targets in the README.
2. THE EvoLab SHALL define the Calibration_Targets in Ticks, using a Tick_Rate of 30 Ticks per second and a speed of 5x, which is 150 Ticks per second of wall-clock time.
3. WHEN the Balanced Ecosystem defaults are used with a calibration Seed, THE Simulation_Engine SHALL produce the first reproduction event by Tick 2400, which is approximately 16 seconds of wall-clock time at 5x.
4. WHEN the Balanced Ecosystem defaults are used with a calibration Seed, THE Simulation_Engine SHALL produce an Organism with Generation_Number 3 or higher by Tick 10800, which is approximately 72 seconds of wall-clock time at 5x.
5. WHEN the Balanced Ecosystem defaults are used with a calibration Seed, THE Simulation_Engine SHALL keep the Organism population above zero through Tick 10800.
6. THE EvoLab SHALL include a headless Vitest calibration test that checks the targets in criteria 3, 4, and 5 over at least 5 fixed calibration Seeds.
7. THE EvoLab SHALL limit calibration to tuning physics, energy, and cost parameters and initial conditions.
8. THE EvoLab SHALL NOT script, inject, pre-train, or fabricate evolutionary outcomes. This prohibition covers hardcoded Brains, hidden Fitness boosts, hidden energy bonuses tied to Genome values, and replayed or synthetic curves.
9. THE UI and README SHALL state that adaptation is not guaranteed in a short demo, and THE UI SHALL NOT claim that adaptation will occur.
10. IF a calibration Seed fails a Calibration_Target, THEN THE calibration test SHALL fail and report the Seed and the target that was missed.
11. THE Tick_Rate SHALL remain 30 Ticks per second and the Calibration_Targets SHALL remain as stated in criteria 3, 4, and 5, unless a benchmark changes them under criterion 12.
12. WHEN the Simulation_Engine is implemented, THE EvoLab SHALL benchmark actual performance on a reference desktop browser, and SHALL adjust a Calibration_Target only if the benchmark shows that the target cannot be met, and SHALL document each adjustment and the measured values in the README.

### Requirement 14: Architecture and Core Testing (Tier 1)

**User Story:** As a developer, I want a clean separation of logic and UI plus automated tests, so that the core is reliable and extendable.

#### Acceptance Criteria

1. THE EvoLab SHALL implement the Simulation_Engine, Brain, Genome operations, PRNG, Intervention_Log, Metrics_Sampler, and Experiment_Runner as TypeScript modules without imports from React or the DOM.
2. THE EvoLab SHALL be built with Vite and run in the browser without a backend, authentication, or external AI API.
3. THE EvoLab SHALL include Vitest unit tests for the PRNG, Brain forward pass, mutation, energy accounting, Fitness, Foraging_Efficiency, reproduction, death, and Intervention_Log recording.
4. THE EvoLab SHALL include fast-check property tests for the following properties:
   1. same-Seed determinism of the Simulation_Engine
   2. pause and resume invariance, tested on a single engine instance without Snapshots
   3. same Seed and same Intervention_Log producing identical World states
   4. live Interventions and Intervention_Log replay producing identical World states
   5. identical Tick 0 World states for Mutation_Rate 0 and Mutation_Rate greater than 0 with the same Seed
   6. mutation with Mutation_Rate 0 producing an identical Genome
   7. Genetic_Trait values staying within bounds after any number of mutations
   8. Brain outputs staying within -1 to 1 for any finite inputs and weights
   9. Energy never exceeding the maximum Energy
   10. Organism positions remaining within World bounds and outside Obstacles
   11. PRNG output staying within its documented range and being reproducible from the same Seed
   12. Foraging_Efficiency being non-negative and finite, and equal to 0 when no Food_Item was consumed
   13. death-based sample means being null, and not 0, when no Organism died during the sampling interval
   14. spatial lookup results being equal to a brute-force reference
5. WHEN `npm run test` is executed, THE EvoLab SHALL run all Vitest and fast-check tests once and exit.
6. THE EvoLab SHALL run its simulation in the main thread, with the Simulation_Engine interface kept compatible with later use in a Web Worker.
7. THE Simulation_Engine SHALL have no dependency on Snapshots or any other Tier 3 feature.
8. WHEN `npm run build` is executed, THE EvoLab SHALL produce a production build that succeeds and can be deployed as static files.
9. THE EvoLab SHALL use a modular architecture in which the Simulation_Engine, Brain, Genome operations, PRNG, Metrics_Sampler, Experiment_Runner, Renderer, and UI panels are separate modules.
10. THE EvoLab SHALL bound memory use by capping the Metrics_Sampler samples, the stored Lineage records, the Analytics_Dashboard event log, the Hall_of_Fame, and the Intervention_Log growth per Run, and SHALL document each cap in the README.
11. THE Simulation_Engine SHALL answer nearest Food_Item, Obstacle, Predator, and Organism lookups through a uniform grid or spatial hash and SHALL NOT use all-pairs scans.
12. FOR ALL World states and query positions, the spatial lookup results SHALL be deterministic and equal to the results of a brute-force reference implementation, including the tie-breaking order (property test).
13. THE EvoLab SHALL depend only on React, TypeScript, Vite, Recharts, Vitest, fast-check, and the type and tooling packages those require, and SHALL add no other dependencies or unnecessary abstractions.

### Requirement 15: Polished Genesis Experience (Tier 2)

**User Story:** As a user, I want an immersive start sequence, so that creating a world feels like bringing an ecosystem to life.

#### Acceptance Criteria

1. WHEN EvoLab starts for the first time in a session, or WHEN the user activates reset, THE EvoLab SHALL show the Genesis flow with inputs for initial Organism count, Preset_Environment, and Seed.
2. THE EvoLab SHALL let the user choose a Seed or randomize it, and SHALL display the Seed in the Genesis flow.
3. WHEN the user confirms Genesis, THE Renderer SHALL show an animated seeding sequence in which Organisms appear and pulse in before the simulation starts.
4. THE seeding sequence SHALL last no longer than 10 seconds.
5. WHEN the user activates skip during the seeding sequence, THE EvoLab SHALL end the sequence and start the simulation immediately.
6. WHERE the user's system sets the reduced motion preference, THE Renderer SHALL replace the seeding animation with a static presentation and SHALL start the simulation without decorative animation.
7. THE EvoLab SHALL compute the animation timing from presentation-only sources, and the animation SHALL NOT draw from the PRNG streams or modify World state.
8. THE EvoLab SHALL create the World through the shared initialization function before the animation starts, so that the same Seed and Genesis_Settings produce the same World whether the animation plays, is skipped, or is replaced by reduced motion.
9. WHEN the seeding sequence ends or is skipped, THE Simulation_Engine SHALL begin at Tick 0 of the created World.
10. THE EvoLab SHALL ensure that the Genesis animation does not change the Tick count at which the simulation starts.

### Requirement 16: Preset Environments (Tier 2)

**User Story:** As a user, I want named environment presets, so that I can quickly start contrasting ecosystems.

#### Acceptance Criteria

1. THE EvoLab SHALL provide four Preset_Environments: Balanced Ecosystem, Scarcity, Predator Pressure, and Extreme Heat.
2. THE Balanced Ecosystem preset SHALL use the default parameter values of EvoLab.
3. THE Scarcity preset SHALL use a lower food spawn rate than the Balanced Ecosystem preset.
4. THE Predator Pressure preset SHALL use a higher predator count than the Balanced Ecosystem preset.
5. THE Extreme Heat preset SHALL use a higher Temperature than the Balanced Ecosystem preset, which raises the metabolic cost of every Organism.
6. THE EvoLab SHALL define each Preset_Environment as a Condition that sets food spawn rate, food maximum, predator count, Temperature, Mutation_Rate, and Mutation_Strength.
7. THE README SHALL document the exact numeric values of each Preset_Environment. These values SHALL be calibrated according to Requirement 13.
8. THE EvoLab SHALL offer the Preset_Environments in Genesis and in God_Mode, and the Experiment_Runner SHALL accept them as Conditions.
9. WHEN the user selects a Preset_Environment in God_Mode during a run, THE Simulation_Engine SHALL apply the preset parameters as Interventions recorded in the Intervention_Log.
10. WHILE a Preset_Environment is active, THE God_Mode SHALL keep every parameter adjustable by the user.

### Requirement 17: Controlled Experiment Mode (Tier 2)

**User Story:** As a researcher, I want to compare populations under different conditions with fixed seeds, so that I can attribute differences to the conditions.

#### Acceptance Criteria

1. THE Experiment_Runner SHALL accept a list of at least two Conditions, a list of one or more Seeds, and a Tick count per Run.
2. THE Experiment_Runner SHALL run every Condition against every Seed, so that each Condition uses the same set of Seeds.
3. THE Experiment_Runner SHALL run each Run headlessly, using the Simulation_Engine without the Renderer.
4. WHILE an experiment is executing, THE Experiment_Runner SHALL yield control to the browser at least every 50 milliseconds, so that the interface stays responsive.
5. WHILE an experiment is executing, THE Experiment_Runner SHALL display progress as completed Runs out of total Runs.
6. WHEN an experiment is running, THE Experiment_Runner SHALL allow the user to cancel it.
7. WHEN a Run completes, THE Experiment_Runner SHALL record the Metrics_Sampler samples of that Run.
8. WHEN all Runs complete, THE EvoLab SHALL display a comparison chart of mean Fitness, mean lifespan, mean Foraging_Efficiency, and population over time for each Condition, using the mean across Seeds.
9. WHEN all Runs complete, THE EvoLab SHALL display a table with, for each Condition, the final mean population, final mean Fitness, final mean lifespan, final mean Foraging_Efficiency, maximum Generation_Number, and the standard deviation across Seeds.
10. THE EvoLab SHALL display the Seeds, the Tick count, and all Condition parameter values together with the results.
11. IF the user supplies fewer than two Conditions, an empty Seed list, or a non-positive Tick count, THEN THE Experiment_Runner SHALL reject the configuration and show a message that names the invalid field.
12. FOR ALL Conditions and Seeds, running the same experiment configuration twice SHALL produce identical results.
13. WHEN the results of an experiment show a difference between Conditions, THE EvoLab SHALL describe it as an observed difference in the simulated runs, and SHALL NOT state a cause beyond the configured Condition parameters.
14. IF the experiment uses fewer than 3 Seeds, THEN THE EvoLab SHALL display a notice that the result is based on a small number of runs.
15. WHEN THE Experiment_Runner aggregates a metric across Seeds, THE Experiment_Runner SHALL exclude missing values, SHALL report the number of contributing Seeds and samples, and SHALL report "no data" if no value contributes.

### Requirement 18: Evolution Showdown (Tier 2)

**User Story:** As a presenter, I want a one-click comparison of a mutating population and a non-mutating population, so that I can show the effect of mutation under identical starting conditions.

#### Acceptance Criteria

1. THE EvoLab SHALL provide the Evolution_Showdown as a preset experiment that compares a mutation-enabled Condition with a mutation-disabled Condition that has Mutation_Rate 0.
2. THE Evolution_Showdown SHALL give both Conditions the same Seeds, the same environmental parameters, and the same initial population Genomes and Organism positions, so that mutation settings are the only difference.
3. THE Evolution_Showdown SHALL run over a configurable number of Seeds and a configurable Tick count, with defaults of 5 Seeds and 6000 Ticks per Run.
4. THE Evolution_Showdown SHALL run headlessly through the Experiment_Runner, show progress as completed Runs out of total Runs, and allow the user to cancel.
5. WHEN the Evolution_Showdown completes, THE EvoLab SHALL report the measured population, mean Fitness, mean lifespan, mean Foraging_Efficiency, and maximum Generation_Number for each Condition, as means across Seeds with standard deviations.
6. THE EvoLab SHALL describe the Evolution_Showdown result using neutral wording and SHALL NOT state in advance or guarantee that the mutation-enabled Condition performs better.
7. IF the mutation-disabled Condition has equal or better measured values than the mutation-enabled Condition, THEN THE EvoLab SHALL report that outcome with the same neutral wording.
8. IF the Evolution_Showdown uses fewer than 3 Seeds, THEN THE EvoLab SHALL display a notice that the result is based on a small number of runs.
9. THE EvoLab SHALL provide a Demo_Showdown configuration that starts at 3 Seeds and 1500 Ticks per Run, and that completes in approximately 30 seconds or less on a reference desktop browser while showing progress.
10. THE EvoLab SHALL document the default and demo Seed counts and Tick counts in the README.
11. FOR ALL Seeds, the initial World states of the mutation-enabled Run and the mutation-disabled Run SHALL be identical in Organisms, Genomes, positions, Food_Items, Obstacles, Predators, and the World_Stream and Genome_Stream states, excluding only the Mutation_Rate and Mutation_Strength settings, as specified in Requirement 4.
12. WHEN the Experiment_Runner is implemented, THE EvoLab SHALL benchmark the Demo_Showdown and SHALL increase its Tick count above 1500 if needed so that reproduction events and measured differences between Conditions can be observed, while the Demo_Showdown stays within the 30 second execution budget.
13. IF the reproduction and measurable differences cannot both be observed within the 30 second budget, THEN THE EvoLab SHALL keep the Demo_Showdown within the budget and SHALL report the measured results in the README without adjustment.
14. WHEN a death-based mean has no contributing values for a Condition, THE EvoLab SHALL report "no data" for that mean and the number of contributing Seeds, as specified in Requirement 11.

### Requirement 19: Hall of Fame and Reseed (Tier 2)

**User Story:** As a user, I want to keep my best organisms and start a new population from one of them, so that I can continue from evolved brains.

#### Acceptance Criteria

1. WHEN an Organism dies, THE EvoLab SHALL update the Hall_of_Fame so that it holds the 5 Organisms with the highest Fitness, breaking ties by lower Organism ID.
2. THE Hall_of_Fame SHALL retain for each entry the Genome, Organism ID, Generation_Number, Fitness, and Foraging_Efficiency.
3. THE EvoLab SHALL display the Hall_of_Fame entries to the user.
4. THE EvoLab SHALL use the Hall_of_Fame ranking only for display and Reseed, and the Simulation_Engine SHALL NOT use it for parent selection or any Organism behavior.
5. WHEN the user selects a Hall_of_Fame entry and confirms Reseed with a user-chosen Seed, initial Organism count, and Mutation_Rate and Mutation_Strength, THE EvoLab SHALL create a new World whose initial population contains exactly one unmutated copy of the selected Genome, and whose remaining initial Organisms are each a mutated variant of the selected Genome.
6. THE EvoLab SHALL draw the mutations for the Reseed from the Mutation_Stream of the chosen Seed.
7. IF the user selects a Mutation_Rate of 0 for Reseed, THEN THE EvoLab SHALL show a notice that all initial Organisms will have identical Genomes.
8. THE EvoLab SHALL keep the Hall_of_Fame in memory so that it persists across resets within the browser session.
9. WHERE localStorage is available, THE EvoLab SHALL save the Hall_of_Fame to localStorage with a schema version.
10. IF localStorage is unavailable, or the stored Hall_of_Fame data is corrupt, does not match the schema, or has an unsupported schema version, THEN THE EvoLab SHALL ignore the stored data, continue with an empty or in-memory Hall_of_Fame, and show no crash.
11. THE EvoLab SHALL provide a unit test for Hall_of_Fame ranking and a unit test for safe failure on corrupt or unavailable storage.

### Requirement 20: Disaster Polish (Tier 2)

**User Story:** As a user, I want Disasters to be clear and dramatic, so that I can see their effect on the ecosystem.

#### Acceptance Criteria

1. WHEN the user selects Meteor Strike, THE EvoLab SHALL let the user choose the strike position by clicking the Canvas.
2. WHEN a Disaster is applied, THE Renderer SHALL draw a visual effect for that Disaster at the position affected.
3. WHERE the user's system sets the reduced motion preference, THE Renderer SHALL show Disaster effects as a static marker.
4. WHILE a Famine is active, THE God_Mode SHALL display the remaining Famine duration in Ticks.
5. THE Disaster visual effects SHALL use only presentation state and SHALL NOT draw from the PRNG streams or modify World state.

### Requirement 21: Visual Design, Usability, and About Panel (Tier 2)

**User Story:** As a user, I want an immersive laboratory interface, so that the tool is engaging and intuitive to use.

#### Acceptance Criteria

1. THE EvoLab SHALL use a dark color theme with a luminous accent palette.
2. THE Renderer SHALL draw each Organism as a glowing shape whose body radius reflects its body size trait and whose color reflects its Energy level.
3. THE Renderer SHALL draw the heading of each Organism visibly, for example with a tail or directional marker.
4. THE Renderer SHALL draw Predators, Food_Items, and Obstacles with distinct colors and shapes that are distinguishable without color alone.
5. THE EvoLab SHALL lay out the Canvas as the primary element, with God_Mode, Brain_Inspector, Analytics_Dashboard, and Hall_of_Fame as panels that the user can open and close.
6. THE EvoLab SHALL give every control a text label or an accessible name.
7. THE EvoLab SHALL keep text contrast at a ratio of at least 4.5:1 against its background.
8. THE EvoLab SHALL provide keyboard shortcuts for pause/resume (Space) and reset (R), and SHALL list them in the UI.
9. WHERE the user's system sets the reduced motion preference, THE Renderer SHALL disable decorative glow animation and particle effects.
10. THE EvoLab SHALL display a short "About this simulation" panel. It SHALL state that Organisms are small neural networks improved by simulated selection and that observed behavior is adaptation within this simulation.
11. THE EvoLab SHALL remain usable at viewport widths of 1280 pixels and above.
12. THE EvoLab SHALL use presentation-only state for all glow, particle, and animation effects, and these effects SHALL NOT affect World state or draw from the PRNG streams.

### Requirement 22: README and Demo Script (Tier 2)

**User Story:** As a judge or developer, I want clear documentation and a demo script, so that I can understand, run, and evaluate the project.

#### Acceptance Criteria

1. THE README SHALL describe the architecture, how to run and test the project, the simulation rules, and the meaning of every displayed metric.
2. THE README SHALL document the Tick_Rate, the Reproduction_Weight, the Preset_Environment values, the Calibration_Targets, and the Evolution_Showdown default and demo configurations.
3. THE README SHALL include a demo script that follows the Three-Minute Demo Flow and states that the outcome depends on the simulation and is not scripted.
4. THE README and UI SHALL describe results as adaptation observed in a simulation, and SHALL NOT claim consciousness, understanding, or general intelligence.
5. THE README SHALL list each Tier 3 feature and mark each as implemented or not implemented.

### Requirement 23: Snapshot Import and Export (Tier 3)

**User Story:** As a user, I want to save and restore a simulation, so that I can continue or share an interesting state.

#### Acceptance Criteria

1. WHEN the user requests export, THE EvoLab SHALL produce a Snapshot as a downloadable JSON file.
2. WHEN the user imports a valid Snapshot file, THE EvoLab SHALL restore the World, the Seed, the PRNG stream states, the parameters, the Intervention_Log, and the Tick count.
3. IF the user imports a file that is not valid JSON or does not match the Snapshot schema, THEN THE EvoLab SHALL keep the current World and show a message that states the reason.
4. FOR ALL valid World states, exporting a Snapshot, importing it, and running N Ticks SHALL produce the same World state as running N Ticks from the original World (round-trip property).
5. THE EvoLab SHALL include a schema version in each Snapshot.
6. IF a Snapshot has a schema version that EvoLab does not support, THEN THE EvoLab SHALL reject the Snapshot and show the supported version.
7. THE Snapshot serializer SHALL produce JSON that a Snapshot parser reads back into an equivalent Snapshot, with a pretty printer for the Snapshot format (parse then print then parse yields an equivalent object).
8. THE EvoLab SHALL include Vitest unit tests for Snapshot validation and a fast-check property test for the Snapshot round-trip.

### Requirement 24: Genome JSON Export and Import (Tier 3)

**User Story:** As a user, I want to export and import a single genome as a file, so that I can share evolved brains.

#### Acceptance Criteria

1. WHERE genome export is enabled, WHEN the user requests export of an Organism or Hall_of_Fame Genome, THE EvoLab SHALL produce a JSON file with a schema version.
2. WHERE genome import is enabled, WHEN the user imports a valid Genome file, THE EvoLab SHALL let the user Reseed from that Genome using the same process as Requirement 19.
3. IF a Genome file has a Brain topology that does not match the active topology, THEN THE EvoLab SHALL reject the file and show the expected topology.
4. IF a Genome file is not valid JSON, does not match the schema, or has an unsupported schema version, THEN THE EvoLab SHALL reject the file and show the reason.
5. FOR ALL valid Genomes, exporting then importing a Genome SHALL produce an equivalent Genome.

### Requirement 25: Sexual Reproduction and Species Tracking (Tier 3)

**User Story:** As a user, I want recombination and visible clusters of similar organisms, so that I can see lineages diverge.

#### Acceptance Criteria

1. WHERE sexual reproduction is enabled, WHEN two Organisms that both meet the reproduction conditions are within contact distance, THE Simulation_Engine SHALL produce an offspring whose Genome is a per-value crossover of the two parent Genomes before mutation.
2. WHERE species tracking is enabled, THE Simulation_Engine SHALL assign each Organism to a cluster of Organisms whose Genome distance to the cluster representative is below a configured threshold.
3. WHERE species tracking is enabled, THE Analytics_Dashboard SHALL chart the number of clusters and the size of each cluster over time.
4. WHERE species tracking is enabled, THE Renderer SHALL color Organisms by cluster.

### Requirement 26: Lineage Tree and Replay (Tier 3)

**User Story:** As a user, I want to view a lineage tree and replay a run, so that I can study how a successful brain arose.

#### Acceptance Criteria

1. WHERE the lineage tree is enabled, THE Brain_Inspector SHALL display the ancestry of the selected Organism as an expandable tree.
2. WHERE replay is enabled, WHEN the user selects a stored Seed, initial settings, Intervention_Log, and Tick count, THE EvoLab SHALL re-run the World from the Seed and apply the Interventions from the Intervention_Log at their recorded Ticks, and show the World at the chosen Tick.
3. WHERE replay is enabled, THE EvoLab SHALL produce a World state at the chosen Tick that is identical to the state produced by the original Run, as guaranteed by Requirement 6.

### Requirement 27: Terrain Zones and Drawn Obstacles (Tier 3)

**User Story:** As a user, I want richer environments, so that I can run more varied experiments.

#### Acceptance Criteria

1. WHERE terrain zones are enabled, THE Simulation_Engine SHALL apply a per-zone food spawn multiplier.
2. WHERE the user draws Obstacles, WHEN the user drags on the Canvas in draw mode, THE Simulation_Engine SHALL add an Obstacle with the dragged rectangle and SHALL record the addition in the Intervention_Log.

### Requirement 28: Web Worker Execution (Tier 3)

**User Story:** As a developer, I want the simulation to run off the main thread, so that the interface stays responsive at high speeds.

#### Acceptance Criteria

1. WHERE a Web Worker is enabled, THE EvoLab SHALL run the Simulation_Engine in the worker.
2. WHERE a Web Worker is enabled, THE EvoLab SHALL produce results equal to the main-thread results for the same Seed, Intervention_Log, and Tick count.

### Requirement 29: CSV Export (Tier 3)

**User Story:** As a researcher, I want to export experiment results, so that I can analyze them in other tools.

#### Acceptance Criteria

1. WHERE experiment export is enabled, THE EvoLab SHALL export experiment results as CSV with one row per Run and sample.
2. WHERE experiment export is enabled, THE EvoLab SHALL include the Condition name, Seed, Tick, and each recorded metric as columns.

## Out of Scope

- A backend, user accounts, authentication, or cloud storage
- External AI APIs or pretrained models
- Mobile and touch layout for viewports below 1280 pixels
- Claims about consciousness, understanding, or general intelligence
- Scripted, pre-trained, or fabricated evolutionary outcomes
