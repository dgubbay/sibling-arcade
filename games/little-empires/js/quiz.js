/* One question for every History Card. A new card stops the game until its question is answered,
   so the fact on the card really gets read. Each entry: [question, right answer, wrong answer, wrong answer].
   The answers are shuffled on screen. Keep the words simple: the players are 8 to 12. */
(function (LE) {
  'use strict';
  LE.quiz = {
    // nations and map
    'n:grk': ['What were the fast rowing ships of Athens called?', 'Triremes', 'Chariots', 'Galleons'],
    'n:rom': ['Which army did Rome beat at Cynoscephalae and Pydna?', 'Macedon', 'Egypt', 'Sparta'],
    'n:mac': ['How far did Alexander the Great lead the army of Macedon?', 'All the way to Egypt and India', 'Only to the next town', 'Across the ocean to America'],
    'm:thessaly': ['What does the name Cynoscephalae mean?', 'Dog heads', 'Horse hills', 'Gold river'],

    // units
    'u:worker': ['What did most people in the ancient world do for a living?', 'They were farmers', 'They were soldiers', 'They were kings'],
    'u:scout': ['Why did armies send riders ahead?', 'To find water, food and the enemy', 'To deliver birthday presents', 'To race each other'],
    'u:mac_javelin': ['What were the Agrianians best at?', 'Throwing javelins', 'Sailing ships', 'Building walls'],
    'u:mac_phalangite': ['About how long was the sarissa pike?', 'As long as a giraffe is tall', 'As long as a pencil', 'As long as a football field'],
    'u:mac_hypaspist': ['What does the word hypaspist mean?', 'Shield bearer', 'Horse rider', 'Wall builder'],
    'u:mac_archer': ['Which island was famous for its archers?', 'Crete', 'Iceland', 'Hawaii'],
    'u:mac_cavalry': ['Why were the riders of Thessaly so good?', 'Its wide plains were perfect for raising horses', 'They rode camels', 'They practised on the beach'],
    'u:rom_veles': ['Who were the velites?', 'The youngest Roman soldiers', 'The oldest Roman soldiers', 'Roman sailors'],
    'u:rom_hastatus': ['What was a scutum?', 'A big curved shield', 'A short sword', 'A helmet with feathers'],
    'u:rom_princeps': ['When did the principes step forward?', 'When the front line got tired', 'At breakfast time', 'Only on holidays'],
    'u:rom_triarius': ['What did Romans say when things got really serious?', 'It has come to the triarii', 'Send in the elephants', 'Time to go home'],
    'u:rom_eques': ['Who could be an eques?', 'A Roman rich enough to own a horse', 'Any child in Rome', 'Only the emperor'],
    'u:grk_peltast': ['What are peltasts named after?', 'Their light crescent shield, the pelte', 'Their loud war cry', 'Their pet goats'],
    'u:grk_hoplite': ['What was special about a hoplite\'s round shield?', 'It also protected the soldier next to him', 'It could fly like a frisbee', 'It was made of glass'],
    'u:grk_thureophoros': ['What kind of shield did Greek soldiers switch to around 280 BC?', 'A lighter oval shield, the thureos', 'A square metal door', 'No shield at all'],
    'u:grk_slinger': ['What could slingers from Rhodes do?', 'Throw lead bullets farther than many archers could shoot', 'Swim across the sea', 'Hide inside trees'],
    'u:grk_cavalry': ['How did the riders from Taras fight?', 'They threw javelins from horseback and rode away', 'They fought from boats', 'They rode backwards'],

    // buildings
    'b:house': ['What did ancient houses have in the middle?', 'A small open courtyard', 'A swimming pool', 'A tall tower'],
    'b:farm': ['What did farmers use to cut the grain?', 'Curved sickles', 'Chainsaws', 'Scissors'],
    'b:granary': ['How did cities keep food for the winter?', 'In dry buildings and big clay jars', 'In the river', 'In a freezer'],
    'b:lumber': ['Which trees were the most useful?', 'Oak and pine', 'Palm and banana', 'Apple and cherry'],
    'b:mine': ['What did King Philip II use the gold of Mount Pangaion for?', 'To pay his army', 'To build a golden statue of a cat', 'To buy a ship to the Moon'],
    'b:barracks': ['What mattered most when soldiers trained together?', 'Marching in step and holding the line', 'Being the tallest', 'Having the shiniest helmet'],
    'b:tower': ['How did lookouts in towers warn the city?', 'They lit signal fires', 'They sent a text message', 'They rang a doorbell'],
    'b:palisade': ['What is a palisade?', 'A fence of sharpened logs', 'A kind of boat', 'A royal palace'],
    'b:market': ['What were the agora and the forum?', 'Busy open squares full of market stalls', 'Underground caves', 'Kinds of soup'],
    'b:range': ['How far could a good slinger hit a target the size of a person?', 'From far away', 'Only from one step away', 'Only with their eyes closed'],
    'b:stable': ['What did riders in this age NOT have?', 'Stirrups', 'Horses', 'Hands'],
    'b:blacksmith': ['What did smiths hammer hot iron into?', 'Sword blades and spear tips', 'Sandwiches', 'Paper'],
    'b:school': ['What did Greek and Roman children write on?', 'Wooden tablets covered in wax', 'Tablet computers', 'Whiteboards'],
    'b:healer': ['What did Hippocrates teach healers to do?', 'Watch patients carefully and write down what they saw', 'Sing loudly to patients', 'Never wash their hands'],
    'b:stonewall': ['What were city walls made of?', 'Big cut stone blocks', 'Sand', 'Ice'],

    // the government seat card depends on the nation
    'gov:grk': ['How many citizens sat on the council of Athens?', '500', '5', '5,000,000'],
    'gov:rom': ['Where did the Roman Senate meet?', 'In a hall called the Curia', 'On a ship', 'At the top of a volcano'],
    'gov:mac': ['What were the palace floors at Pella and Aigai made of?', 'Pebble mosaics', 'Gold coins', 'Carpet']
  };
})(globalThis.LE = globalThis.LE || {});
