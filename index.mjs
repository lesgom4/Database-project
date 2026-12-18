import express from 'express';
import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';
import session from 'express-session';
const apiKey ='noms_sk_live_FoTIGZOiCqxB9lF4ahAtBodr25NVAsle3sfwiF' 
const app = express();


app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


app.use((req, res, next) => {
   
    next();
});


//for Express to get values using the POST method
app.use(express.urlencoded({extended:true}));

//setting up database connection pool, replace values in red
const pool = mysql.createPool({
    host: "e11wl4mksauxgu1w.cbetxkdyhwsb.us-east-1.rds.amazonaws.com",
    user: "zi149p4frap6nx7f",
    password: "un1jpam7csvxvn70",
    database: "vkestfncqsoesm0v",
    connectionLimit: 10,
    waitForConnections: true
});

//initialize this server app to use sessions
app.set('trust proxy', 1) // trust first proxy
app.use(session({
    secret: 'baking-is-my-passion',
    resave: false,
    saveUninitialized: true,
}));

/**
 * Routes!
 */
app.get('/', isUserAuthenticated, (req, res) => {
  res.render('home.ejs');
  
});

app.get('/login', async (req, res) => {
    res.render('login.ejs');
  
});

app.post('/login', async (req, res) => {

    //retrieving the entered (guessed)
    //username and password from the form
    let username = req.body.username;
    let password = req.body.password;

    //select the user that matches the username 
    //typed in the form
    let checkUserQuery = 
    `SELECT * FROM Login 
    WHERE username = ?`;

    let params = [username];
    let [ rows ] = await pool.query(checkUserQuery, params);

    //if no user is found, we know they
    //typed in the wrong username
    if (rows.length == 1
         && await bcrypt.compare(password, rows[0].password)) {    
        
        req.session.authenticated = true;
        req.session.role = rows[0].type;
        req.session.username = username;
        req.session.userID = rows [0].userID;
        
        res.redirect('/');
    } else {
        res.render('login.ejs', {error : 'Bad.'});
    }



    //if they have the right username and password
    //then i'll let them see the home page
    //which is the only page that has a link 
    //to the quotes list
})

app.get('/signup', (req, res) => {
    res.render('signup.ejs');
})

app.post('/createUser', async (req, res) => {
    let username = req.body.username;
    let password = req.body.password;

    let createUserSql = `INSERT INTO Login (username, password) 
               VALUES (?, ?)`;

    let hashedPassword = await bcrypt.hash(password, 10);
    let params = [username, hashedPassword];

    const [rows] = await pool.query(createUserSql, params);

    res.redirect('/');

});

app.get('/menu', isUserAuthenticated, async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM Menu');

    const [favoriteRows] = await pool.query(
        'SELECT foodID FROM Favorites WHERE userID = ?',
        [req.session.userID]
    );

    const favorites = favoriteRows.map(item => Number(item.foodID));

    res.render('menu.ejs', {
        menu: rows,
        favorites: favorites
    });
});


// Add an item to favorites
app.post('/likeFood', isUserAuthenticated, async (req, res) => {
    try {
        const foodID = Number(req.body.foodID);

        await pool.query(
            'INSERT IGNORE INTO Favorites (userID, foodID) VALUES (?, ?)',
            [req.session.userID, foodID]
        );

        res.json({ successful: true });

    } catch (error) {
        console.log(error);
        res.status(500).json({ successful: false });
    }
});

// Remove an item from favorites
app.post('/unlikeFood', isUserAuthenticated, async (req, res) => {
    try {
        const foodID = Number(req.body.foodID);

        await pool.query(
            'DELETE FROM Favorites WHERE userID = ? AND foodID = ?',
            [req.session.userID, foodID]
        );

        res.json({ successful: true });

    } catch (error) {
        console.log(error);
        res.status(500).json({ successful: false });
    }
});

async function toggleFavorite(foodID, heart) {

    let isFavorite = heart.classList.contains('bi-heart-fill');

    let url = isFavorite ? '/unlikeFood' : '/likeFood';

    console.log("Heart clicked!");
    console.log("Food ID:", foodID);
    console.log("Sending request to:", url);

    try {
        let response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ foodID: foodID })
        });

        let result = await response.json();

        console.log("Server response:", result);

        if (response.ok && result.successful) {

            if (isFavorite) {
                heart.classList.replace('bi-heart-fill', 'bi-heart');
            } else {
                heart.classList.replace('bi-heart', 'bi-heart-fill');
            }

            console.log("Heart updated!");

        } else {
            console.log("Favorite was not saved.");
        }

    } catch (error) {
        console.log("Error:", error);
    }
}


app.get('/logout', isUserAuthenticated, async (req, res) => {
    //destroys the lockbox in locker thats assigned
    //to this user
    req.session.destroy(callback => {
        //callback is what happens after
        //redirect to the base route
        res.redirect('/');
    })
})

app.get('/admin', isUserAuthenticatedAdmin, async (req, res) => {
    let revanue = 0;

    let ordersQuery = 'SELECT * FROM `Order`';
    const [rows] = await pool.query(ordersQuery);
    for (let row of rows) {
        revanue = revanue + row.cost;
    }

    let usersQuery = `SELECT * FROM Login`;
    const [rows2] = await pool.query(usersQuery);

    let foodOrdersQuery = `SELECT * FROM FoodOrders`;
    const [rows3] = await pool.query(foodOrdersQuery);

    let foodsQuery = `Select * FROM Menu`;
    const [rows4] = await pool.query(foodsQuery);

    res.render("admin.ejs", {revanue: revanue, orders: rows, users: rows2, foodOrders: rows3, foods: rows4})
})




app.get('/order', isUserAuthenticated, async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM Menu');

    res.render('order.ejs', { foods: rows });
});


app.post('/createOrder', isUserAuthenticated, async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const items = req.body.items || {};


        // Get selected foods with quantities greater than 0
        const selectedItems = Object.entries(items)
            .filter(([key, quantity]) =>
                Number.isInteger(Number(quantity)) &&
                Number(quantity) > 0
            )
            .map(([key, quantity]) => ({
                foodID: Number(key.split('_')[0]),
                quantity: Number(quantity)
            }));

        console.log("Selected items:", selectedItems);

        if (selectedItems.length === 0) {
            return res.status(400).send('Please select at least one item.');
        }

        //gets prices from data base 
        await connection.beginTransaction();

        // Get food prices from Menu
        const foodIDs = selectedItems.map(item => item.foodID);
        const placeholders = foodIDs.map(() => '?').join(',');

        const [foods] = await connection.query(
            `SELECT foodID, cost FROM Menu
             WHERE foodID IN (${placeholders})`,
            foodIDs
        );

        console.log("Foods found in database:", foods);

        if (foods.length !== selectedItems.length) {
            throw new Error('One or more selected food items were not found.');
        }

        // Calculate total cost
        let totalCost = 0;

        for (let item of selectedItems) {
            const food = foods.find(
                food => Number(food.foodID) === item.foodID
            );

            totalCost += Number(food.cost) * item.quantity;
        }

        // Insert order into Order table using user ID
        const [orderResult] = await connection.query(
            'INSERT INTO `Order` (userId, cost) VALUES (?, ?)',
            [req.session.userID, totalCost]
        );

        const orderID = orderResult.insertId;

        // Insert food items into FoodOrders table
        // connects orderID, foodID, and quantity
        for (let item of selectedItems) {
            await connection.query(
                `INSERT INTO FoodOrders (orderID, foodID, quantity)
                 VALUES (?, ?, ?)`,
                [orderID, item.foodID, item.quantity]
            );
        }

        await connection.commit();

        res.send(
            `Order placed successfully! Your order total is $${totalCost.toFixed(2)}.`
        );

    } catch (error) {
        await connection.rollback();

        console.error('CREATE ORDER ERROR:', error);

        res.status(500).send('Unable to place your order.');

    } finally {
        connection.release();
    }
});

/**
 * Middleware Functions
 */

/**
 * Middleware Functions
 */

//middleware function
//that checks if you're authenticated
function isUserAuthenticated(req, res, next) {
    if (req.session.authenticated) {
        next();
    } else {
        res.redirect('/login');
    }
}

function isUserAuthenticatedAdmin(req, res, next) {
    if (req.session.authenticated && req.session.role == 1) {
        next();
    } else {
        if(req.session.authenticated) {
            res.redirect('/error');
        } else {
            res.redirect('/login');
        }
    }
}


/**
 * Login Generator Functions
 */

let letters = ['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p','q','r','s','t','u','v','w','x','y','z'];
let username = '';
let password = '';

function getUserLetters() {
    let letter = letters[Math.ceil(Math.random() * (26))];
    let numLetters = Math.ceil(Math.random() *4);
    for(let i = 0; i < numLetters; i++) {
        username = username + letter;
    }
}

function getUserNumbers() {
    let numNums = Math.ceil(Math.random() * 8);
    for(let i = 0; i < numNums; i++) {
        username = username + Math.floor(Math.random() * 10);
    }
}

function generatePassword() {
    let length = Math.ceil(Math.random() *10) + 3;
    for(let i = 0; i < length; i++) {
        if(Math.floor(Math.random()*2) == 0) {
            password = password + Math.floor(Math.random() * 10);
        } else {
            password = password + letters[Math.ceil(Math.random() * (26))];
        }
    }
}

async function generateUser() {
    getUserLetters();
    username = username = "-";
    getUserNumbers();
    generatePassword();

    password = await bcrypt.hash(password, 10);


    let createUserSql = `INSERT INTO Login (username, password) 
               VALUES (?, ?)`;
    let params = [username, hashedPassword];

    const [rows] = await pool.query(createUserSql, params);
}

/**
 * Order Generator Functions
 */

let userId;
let foodList = [];
let uniqueFoodList = [];
let quantityList = [];
let cost = 0;
let orderId = 0;

async function getRandomUserID() {
    //get all userIDs
    let userIdsQuery = 
    `SELECT userID FROM Login 
    WHERE 1`;

    let [ rows ] = await pool.query(userIdsQuery);

    //select a random userid
    userId = rows[Math.ceil(Math.random() * rows.length)];
}

async function getOrderedFoodList() {
    //get a random number of food to order
    let foodsOrderedNum = Math.ceil(Math.random() * 5);

    //get the food table
    let foodQuery = 
    `SELECT * FROM Menu 
    WHERE 1`;

    let [ rows ] = await pool.query(foodQuery);

    //get random foodIDs
    for(let i = 0; i < foodsOrderedNum; i++){
        foodList[i] = rows[Math.ceil(Math.random() * rows.length)].foodID;
    }    
}

async function getConsolidatedFoodList() {
    let unique;
    //set the first unique food as first foodList item
    uniqueFoodList[0] = foodList[0]
    for (let i = 1; i < foodList.length; i++) {
        unique = true;
        for (let j = 0; j < uniqueFoodList.length; j++) {
            //if the current food is in the unique list, it it not unique
            if(foodList[i] === unique[j]) {
                unique = false;
                break;
            }
        }
        //if it is unique, add to the unique list
        if (unique === true) {
            uniqueFoodList[i] = foodList[i];
        }
    }

    //go through the entire food list and look for each entry for each unique id, add number of each unique id
    //to the quantity list, indexes correspond to the same index in uniqueFoodList
    for (let i = 0; i < uniqueFoodList.length; i++) {
        quantityList[i] = 0;
        for (let j = 0; j < foodList; j++) {
            if(foodList[j] === uniqueFoodList[j]) {
                quantityList[i] = quantityList[i] + 1;
            }
        }
    }

}

async function getCost() {
    //for each item in the uniqueFoodList, make a query
    for (let i = 0; i < uniqueFoodList.length; i++) {
        let costQuery = 
        `SELECT cost FROM Menu 
        WHERE foodId = ?`;

    let params = [uniqueFoodList[i]];
    const [ rows2 ] = await pool.query(costQuery, params);
    //cost will be the queried food cost * the correspondig quantity in quantityList
    cost = cost + (rows2[0] * quantityList[i]);
    }
}

async function generateOrder() {
    //does all the helper functions
    getRandomUserID();
    getOrderedFoodList();
    getConsolidatedFoodList();
    getCost();

    // let orderIDQuery = 
    // `SELECT orderID FROM Orders 
    // WHERE 1`;

    // let [ rows3 ] = await pool.query(orderIDQuery);
    // nextOrderId = rows3[rows3.length-1];

    //makes query with all the data we collected
    let createOrderSql = `INSERT INTO Order (userId, cost) 
               VALUES (?, ?)`;
    let orderParams = [userId, cost];
    const [ rows3 ] = await pool.query(createOrderSql, orderParams);
    //saves orderId for use with FoodOrders table
    orderId = rows3[0].orderId;


    //go through uniqueFoodList, get the ID and quantity 
    for(let i = 0; i < uniqueFoodList.length; i++) {
        foodID = uniqueFoodList[i];
        quantity = quantityList[i];
        //make a query with the unique foodID, its corresponding quantity, and this order's ID
        let createFoodOrderSQL = `INSERT INTO FoodOrders (userID, foodID, quantity) 
               VALUES (?, ?)`;
        let foodOrderParams = [orderId, foodID, quantity];
        const [ rows4 ] = await pool.query(createFoodOrderSQL, foodOrderParams);
    }

}




app.get('/apiTest', async (req, res) => {
    try {
        const response = await fetch(
            'https://api.noms.sh/v1/foods?page_size=3&q=apple',
            {
                headers: {
                    'X-API-Key': apiKey
                }
            }
        );

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to retrieve food names');
    }
});


/* 
receives a food search from the customer & send a request to NOMS. 
Then it would send information back to the browser to display the food information on the website.
app.get('/api/foods', async (req, res) => {
    try {
        const search = req.query.search;

        const fetchString =
            `https://api.noms.sh/v1/foods?page_size=5&q=${encodeURIComponent(search)}`;

        const response = await fetch(fetchString, {
            headers: {
                'X-API-Key': apiKey
            }
        });

        const foodData = await response.json();

        res.json(foodData);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: 'Unable to retrieve food information.'
        });
    }
}); 

listFoodData function to get food information from NOMS API and send it to the browser
async function searchFood() {

    const search = document.getElementById('foodSearch').value;

    try {
        const response = await fetch(
            `/api/foods?search=${encodeURIComponent(search)}`
        );

        const foodData = await response.json();

        if (!response.ok) {
            throw new Error('Unable to retrieve food information.');
        }

        listFoodData(foodData);

    } catch (error) {
        console.log(error);

        document.getElementById('foodResults').textContent =
            'Unable to load food information.';
    }
}


function listFoodData(foodData) {

    const results = document.getElementById('foodResults');

    results.innerHTML = '';

    //  assume the API returns an array called foods.

    const foods = foodData.foods;

    if (!foods || foods.length === 0) {
        results.textContent = 'No foods found.';
        return;
    }

    for (let food of foods) {

        const foodItem = document.createElement('div');

        const foodName = document.createElement('h3');
        foodName.textContent = food.name;

        foodItem.appendChild(foodName);
        results.appendChild(foodItem);
    }
}
*/

app.get('/menu', isUserAuthenticated, async (req, res) => {
    try {
        let query = 'SELECT * FROM Menu';
        const [rows] = await pool.query(query);

        console.log(rows);

        res.render('menu.ejs', { menu: rows });

    } catch (error) {
        console.error("MENU ERROR:", error);
        res.status(500).send('Unable to load menu');
    }
});

app.listen(3000, ()=>
    {
    console.log("Express server running")})



