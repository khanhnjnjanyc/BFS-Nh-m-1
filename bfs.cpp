#include <bits/stdc++.h>
using namespace std;

vector<vector<int>> adj;

void bfs_step(int start, int n, vector<int> &parent){
    vector<bool> visited(n + 1, false);
    queue<int> q;

    ofstream fout("steps.txt"); // mở file ghi từng bước BFS

    q.push(start);
    visited[start] = true;
    parent[start] = -1;

    int step = 0;

    while(!q.empty()){
        fout << "STEP\n";

        queue<int> temp = q;
        fout << "QUEUE ";
        while(!temp.empty()){
            fout << temp.front() << " ";
            temp.pop();
        }
        fout << "\n";

        int u = q.front(); q.pop();
        fout << "VISIT " << u << "\n";

        for(int v : adj[u]){
            fout << "EDGE " << u << " " << v << "\n";
            if(!visited[v]){
                visited[v] = true;
                parent[v] = u;
                q.push(v);
                fout << "PUSH " << v << "\n";
            }
        }

        step++;
    }

    fout.close();
    cout << "Da ghi steps.txt\n";
}

void find_path(int start, int end, vector<int> &parent){
    if(start == end){
        cout << "Duong di: " << start << endl;
        return;
    }

    if(parent[end] == -1){
        cout << "Khong co duong di\n";
        return;
    }

    vector<int> path;
    int v = end;

    while(v != -1){
        path.push_back(v);
        v = parent[v];
    }

    reverse(path.begin(), path.end());

    cout << "Duong di: ";
    for(int x : path){
        cout << x << " ";
    }
    cout << endl;
}

int count_components(int n){
    vector<bool> visited(n + 1, false);
    int cnt = 0;

    for(int i = 1; i <= n; i++){
        if(!visited[i]){
            cnt++;
            queue<int> q;
            q.push(i);
            visited[i] = true;

            while(!q.empty()){
                int u = q.front(); q.pop();

                for(int v : adj[u]){
                    if(!visited[v]){
                        visited[v] = true;
                        q.push(v);
                    }
                }
            }
        }
    }
    return cnt;
}

int main(){
    int n;
    cin >> n;
    adj.resize(n + 1);

    int type;
    cin >> type;

    if(type == 1){
        int m; cin >> m;
        for(int i = 0; i < m; i++){
            int u, v;
            cin >> u >> v;
            adj[u].push_back(v);
            adj[v].push_back(u);
        }
    }
    else if(type == 2){
        vector<vector<int>> a(n + 1, vector<int>(n + 1));
        for(int i = 1; i <= n; i++){
            for(int j = 1; j <= n; j++){
                cin >> a[i][j];
                if(a[i][j] == 1){
                    adj[i].push_back(j);
                }
            }
        }
    }

    int start, end;
    cin >> start >> end;
    vector<int> parent(n + 1, -1);

    bfs_step(start, n, parent);
    find_path(start, end, parent);

    cout << "So thanh phan lien thong: " << count_components(n) << endl;

    return 0;
}